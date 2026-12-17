
/* 
 * GamingWorld Customer Care
 * Requires app.js to load first.
 */

(() => {
  // ==========================================
  // 1. HELPER FUNCTIONS
  // ==========================================

  const $ = (id) => document.getElementById(id);

  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[char]));

  const set = (id, value) => {
    const element = $(id);

    if (element) {
      element.textContent = value;
    }
  };

  const allowedImage = [
    'image/jpeg',
    'image/png',
    'image/webp'
  ];

  const maxImage = 5 * 1024 * 1024;


  // ==========================================
  // 2. AUTHENTICATION
  // ==========================================

  async function user() {
    const { data, error } = await sbClient.auth.getUser();

    if (error) {
      throw error;
    }

    return data.user;
  }


  // ==========================================
  // 3. TICKET DISPLAY
  // ==========================================

  function ticketCard(ticket, replies, imageUrl = '') {
    const replyHtml = replies.map((reply) => `
      <div class="gw-reply">
        <b>${reply.is_admin ? 'GamingWorld Support' : 'You'}</b>

        <p>${esc(reply.message)}</p>

        <small>
          ${new Date(reply.created_at).toLocaleString()}
        </small>
      </div>
    `).join('');

    return `
      <article class="gw-ticket">

        <header>
          <b>${esc(ticket.ticket_code)}</b>

          <span class="gw-status">
            ${esc(ticket.status)}
          </span>
        </header>

        <h3>${esc(ticket.subject)}</h3>

        <p>
          <b>Category:</b>
          ${esc(ticket.category)}
        </p>

        <p>${esc(ticket.description)}</p>

        ${
          imageUrl
            ? `
              <p>
                <a
                  href="${imageUrl}"
                  target="_blank"
                  rel="noopener"
                >
                  View attached screenshot
                </a>
              </p>
            `
            : ''
        }

        <small>
          Created: ${new Date(ticket.created_at).toLocaleString()}
          ·
          Updated: ${new Date(ticket.updated_at).toLocaleString()}
        </small>

        <h4>Ticket history / replies</h4>

        ${replyHtml || '<p>No replies yet.</p>'}

      </article>
    `;
  }


  // ==========================================
  // 4. LOAD USER TICKETS
  // ==========================================

  async function loadMyTickets() {
    const area = $('myTickets');

    if (!area) return;

    const me = await user();

    if (!me) {
      area.textContent = 'Please log in to view your support tickets.';
      return;
    }

    const { data: tickets, error } = await sbClient
      .from('customer_care_tickets')
      .select('*')
      .eq('user_id', me.id)
      .order('created_at', { ascending: false });

    if (error) {
      area.textContent = error.message;
      return;
    }

    if (!tickets?.length) {
      area.textContent = 'You have not submitted any support tickets yet.';
      return;
    }

    const chunks = await Promise.all(
      tickets.map(async (ticket) => {

        const [
          { data: replies, error: replyError },
          signed
        ] = await Promise.all([

          sbClient
            .from('customer_care_replies')
            .select('*')
            .eq('ticket_id', ticket.id)
            .order('created_at', { ascending: true }),

          ticket.attachment_path
            ? sbClient
                .storage
                .from('customer-care-attachments')
                .createSignedUrl(ticket.attachment_path, 3600)
            : Promise.resolve({
                data: null,
                error: null
              })

        ]);

        if (replyError) {
          console.warn(replyError.message);
        }

        return ticketCard(
          ticket,
          replies || [],
          signed.data?.signedUrl || ''
        );
      })
    );

    area.innerHTML = chunks.join('');
  }


  // ==========================================
  // 5. SUBMIT SUPPORT TICKET
  // ==========================================

  async function submitTicket(event) {
    event.preventDefault();

    const output = $('ticketMessage');

    const me = await user();

    if (!me) {
      set('ticketMessage', 'Please log in first.');
      return;
    }

    const subject = $('ticketSubject').value.trim();
    const category = $('ticketCategory').value;
    const description = $('ticketDescription').value.trim();

    const file =
      $('ticketScreenshot').files?.[0] || null;

    if (!subject || !description) {
      set(
        'ticketMessage',
        'Please enter a subject and describe the issue.'
      );

      return;
    }

    // Validate screenshot.

    if (
      file &&
      (
        !allowedImage.includes(file.type) ||
        file.size > maxImage
      )
    ) {
      set(
        'ticketMessage',
        'Screenshot must be JPG, PNG or WEBP and no larger than 5 MB.'
      );

      return;
    }

    let attachment_path = null;

    // Upload screenshot if provided.

    if (file) {

      const safeName = String(file.name)
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/^\.+|\.+$/g, '')
        .slice(-100) || 'screenshot';

      attachment_path =
        `${me.id}/${crypto.randomUUID()}-${safeName}`;

      set('ticketMessage', 'Uploading screenshot…');

      const { error } = await sbClient
        .storage
        .from('customer-care-attachments')
        .upload(
          attachment_path,
          file,
          {
            contentType: file.type,
            upsert: false
          }
        );

      if (error) {
        set(
          'ticketMessage',
          `Screenshot upload failed: ${error.message}`
        );

        return;
      }
    }

    // Save ticket in database.

    set('ticketMessage', 'Submitting your ticket…');

    const { data, error } = await sbClient
      .from('customer_care_tickets')
      .insert({
        user_id: me.id,
        subject,
        category,
        description,
        attachment_path
      })
      .select('ticket_code')
      .single();

    if (error) {
      set(
        'ticketMessage',
        `Could not submit ticket: ${error.message}`
      );

      return;
    }

    $('ticketForm').reset();

    set(
      'ticketMessage',
      `Ticket submitted successfully. Your ticket ID is ${data.ticket_code}.`
    );

    await loadMyTickets();
  }


  // ==========================================
  // 6. ADMIN TICKET DASHBOARD
  // ==========================================

  async function loadAdminTickets() {
    const area = $('adminTickets');

    if (!area) return;

    // Verify admin access.

    const {
      data: isAdmin,
      error: adminError
    } = await sbClient.rpc('is_gamingworld_admin');

    if (adminError || !isAdmin) {
      area.textContent =
        'Access denied. GamingWorld admins only.';

      return;
    }

    // Fetch tickets.

    const { data: tickets, error } = await sbClient
      .from('customer_care_tickets')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      area.textContent = error.message;
      return;
    }

    if (!tickets?.length) {
      area.textContent = 'No Customer Care tickets yet.';
      return;
    }

    // Display tickets.

    area.innerHTML = tickets.map((ticket) => `
      <article class="gw-ticket">

        <header>
          <b>${esc(ticket.ticket_code)}</b>

          <span class="gw-status">
            ${esc(ticket.status)}
          </span>
        </header>

        <h3>${esc(ticket.subject)}</h3>

        <p>
          <b>Category:</b>
          ${esc(ticket.category)}
          ·
          <b>User:</b>
          ${esc(ticket.user_id)}
        </p>

        <p>${esc(ticket.description)}</p>

        <div id="adminReplies-${ticket.id}">
          Loading replies…
        </div>

        <label for="status-${ticket.id}">
          Status
        </label>

        <select id="status-${ticket.id}">

          <option
            ${ticket.status === 'Pending' ? 'selected' : ''}
          >
            Pending
          </option>

          <option
            ${ticket.status === 'In Progress' ? 'selected' : ''}
          >
            In Progress
          </option>

          <option
            ${ticket.status === 'Resolved' ? 'selected' : ''}
          >
            Resolved
          </option>

        </select>

        <label for="reply-${ticket.id}">
          Reply to gamer
        </label>

        <textarea
          id="reply-${ticket.id}"
          rows="3"
          placeholder="Write an official support reply…"
        ></textarea>

        <button
          type="button"
          data-save-ticket="${ticket.id}"
        >
          Save status
        </button>

        <button
          type="button"
          data-reply-ticket="${ticket.id}"
        >
          Send reply
        </button>

        <p
          id="adminMessage-${ticket.id}"
          aria-live="polite"
        ></p>

      </article>
    `).join('');

    // Load replies for each ticket.

    for (const ticket of tickets) {

      const {
        data: replies,
        error: replyError
      } = await sbClient
        .from('customer_care_replies')
        .select('*')
        .eq('ticket_id', ticket.id)
        .order('created_at', { ascending: true });

      const node = $(`adminReplies-${ticket.id}`);

      if (node) {
        node.innerHTML = (replies || []).map((reply) => `
          <div class="gw-reply">

            <b>
              ${reply.is_admin ? 'Support' : 'Gamer'}
            </b>

            <p>${esc(reply.message)}</p>

            <small>
              ${new Date(reply.created_at).toLocaleString()}
            </small>

          </div>
        `).join('') || '<p>No replies yet.</p>';
      }

      if (replyError) {
        console.warn(replyError.message);
      }
    }

    // Connect admin buttons.

    area
      .querySelectorAll('[data-save-ticket]')
      .forEach((button) => {

        button.addEventListener('click', () => {
          updateStatus(button.dataset.saveTicket);
        });

      });

    area
      .querySelectorAll('[data-reply-ticket]')
      .forEach((button) => {

        button.addEventListener('click', () => {
          sendReply(button.dataset.replyTicket);
        });

      });
  }


  // ==========================================
  // 7. UPDATE TICKET STATUS
  // ==========================================

  async function updateStatus(id) {

    const status = $(`status-${id}`).value;

    const { error } = await sbClient
      .from('customer_care_tickets')
      .update({ status })
      .eq('id', id);

    set(
      `adminMessage-${id}`,
      error ? error.message : 'Status updated.'
    );

    if (!error) {
      loadAdminTickets();
    }
  }


  // ==========================================
  // 8. SEND ADMIN REPLY
  // ==========================================

  async function sendReply(id) {

    const field = $(`reply-${id}`);
    const value = field.value.trim();

    if (!value) {
      set(
        `adminMessage-${id}`,
        'Write a reply first.'
      );

      return;
    }

    const { data: auth } =
      await sbClient.auth.getUser();

    const { data: ticket } = await sbClient
      .from('customer_care_tickets')
      .select('user_id, ticket_code')
      .eq('id', id)
      .single();

    const { error } = await sbClient
      .from('customer_care_replies')
      .insert({
        ticket_id: id,
        admin_id: auth.user.id,
        message: value,
        is_admin: true
      });

    if (error) {
      set(`adminMessage-${id}`, error.message);
      return;
    }

    // Notify the gamer.

    if (ticket && ticket.user_id !== auth.user.id) {

      const { error: noticeError } = await sbClient
        .from('notifications')
        .insert({

          user_id: ticket.user_id,
          sender_id: auth.user.id,
          type: 'customer_care',

          message:
            `GamingWorld Support replied to ticket ${ticket.ticket_code}.`

        });

      if (noticeError) {
        console.warn(
          'Ticket reply notification could not be created:',
          noticeError.message
        );
      }
    }

    field.value = '';

    set(
      `adminMessage-${id}`,
      'Reply sent.'
    );

    await loadAdminTickets();
  }


  // ==========================================
  // 9. PAGE INITIALIZATION
  // ==========================================

  document.addEventListener(
    'DOMContentLoaded',
    async () => {

      try {

        // Customer Care page.

        if ($('ticketForm')) {

          $('ticketForm').addEventListener(
            'submit',
            submitTicket
          );

          await loadMyTickets();
        }

        // Admin Customer Care page.

        if ($('adminTickets')) {
          await loadAdminTickets();
        }

      } catch (error) {

        console.error(error);

        set(
          'ticketMessage',
          error.message
        );

      }

    }
  );

})();
