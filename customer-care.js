
/* GamingWorld Customer Care Admin and User Support */
(() => {
  const $ = (id) => document.getElementById(id);

  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[c]));

  const set = (id, value) => {
    if ($(id)) $(id).textContent = value;
  };

  const allowedImage = ['image/jpeg', 'image/png', 'image/webp'];
  const maxImage = 5 * 1024 * 1024;

  async function user() {
    const { data, error } = await sbClient.auth.getUser();
    if (error) throw error;
    return data.user;
  }

  function ticketReplies(replies) {
    return replies.map((r) => `
      <div class="gw-reply">
        <b>${r.is_admin ? 'GamingWorld Support' : 'You'}</b>
        <p>${esc(r.message)}</p>
        <small>${new Date(r.created_at).toLocaleString()}</small>
      </div>
    `).join('');
  }

  function ticketCard(ticket, replies = [], imageUrl = '', archived = false) {
    const buttons = archived
      ? `<button class="gw-restore-btn" data-restore-ticket="${esc(ticket.id)}">
           Restore ticket
         </button>`
      : `
        <button type="button" data-save-ticket="${esc(ticket.id)}">
          Save status
        </button>

        <button type="button" data-reply-ticket="${esc(ticket.id)}">
          Send reply
        </button>

        ${ticket.status === 'Resolved'
          ? `<button type="button" class="gw-archive-btn"
               data-archive-ticket="${esc(ticket.id)}">
               Archive ticket
             </button>`
          : ''}
      `;

    const adminControls = archived ? '' : `
      <label for="status-${esc(ticket.id)}">Status</label>

      <select id="status-${esc(ticket.id)}">
        <option ${ticket.status === 'Pending' ? 'selected' : ''}>Pending</option>
        <option ${ticket.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
        <option ${ticket.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
      </select>

      <label for="reply-${esc(ticket.id)}">Reply to gamer</label>

      <textarea
        id="reply-${esc(ticket.id)}"
        rows="3"
        maxlength="6000"
        placeholder="Write an official support reply..."
      ></textarea>
    `;

    return `
      <article class="gw-ticket">
        <header>
          <b>${esc(ticket.ticket_code)}</b>
          <span class="gw-status">${esc(ticket.status)}</span>
        </header>

        <h3>${esc(ticket.subject)}</h3>

        <p>
          <b>Category:</b> ${esc(ticket.category)}
          ${archived ? '' : ` · <b>User:</b> ${esc(ticket.user_id)}`}
        </p>

        <p>${esc(ticket.description)}</p>

        ${imageUrl
          ? `<p><a href="${esc(imageUrl)}" target="_blank" rel="noopener">
               View attached screenshot
             </a></p>`
          : ''}

        <small>
          Created: ${new Date(ticket.created_at).toLocaleString()}
          · Updated: ${new Date(ticket.updated_at).toLocaleString()}
        </small>

        <h4>Ticket history / replies</h4>

        ${ticketReplies(replies) || '<p>No replies yet.</p>'}

        ${adminControls}

        ${buttons}

        <p id="adminMessage-${esc(ticket.id)}"
           class="gw-admin-message"
           aria-live="polite"></p>
      </article>
    `;
  }

  async function loadMyTickets() {
    const area = $('myTickets');
    if (!area) return;

    try {
      const me = await user();

      if (!me) {
        area.textContent = 'Please log in to view your support tickets.';
        return;
      }

      const { data: tickets, error } = await sbClient
        .from('customer_care_tickets')
        .select('*')
        .eq('user_id', me.id)
        .is('archived_at', null)
        .order('created_at', { ascending: false });

      if (error) {
        area.textContent = error.message;
        return;
      }

      if (!tickets?.length) {
        area.textContent = 'You have not submitted any support tickets yet.';
        return;
      }

      const chunks = await Promise.all(tickets.map(async (ticket) => {
        const [replyResult, signedResult] = await Promise.all([
          sbClient
            .from('customer_care_replies')
            .select('*')
            .eq('ticket_id', ticket.id)
            .order('created_at', { ascending: true }),

          ticket.attachment_path
            ? sbClient.storage
                .from('customer-care-attachments')
                .createSignedUrl(ticket.attachment_path, 3600)
            : Promise.resolve({ data: null, error: null })
        ]);

        if (replyResult.error) console.warn(replyResult.error.message);

        return ticketCard(
          ticket,
          replyResult.data || [],
          signedResult.data?.signedUrl || ''
        );
      }));

      area.innerHTML = chunks.join('');
    } catch (error) {
      area.textContent = error.message;
    }
  }

  async function submitTicket(e) {
    e.preventDefault();

    try {
      const me = await user();

      if (!me) {
        set('ticketMessage', 'Please log in first.');
        return;
      }

      const subject = $('ticketSubject').value.trim();
      const category = $('ticketCategory').value;
      const description = $('ticketDescription').value.trim();
      const file = $('ticketScreenshot').files?.[0] || null;

      if (!subject || !description) {
        set('ticketMessage', 'Please enter a subject and describe the issue.');
        return;
      }

      if (file && (!allowedImage.includes(file.type) || file.size > maxImage)) {
        set('ticketMessage', 'Screenshot must be JPG, PNG or WEBP and no larger than 5 MB.');
        return;
      }

      let attachment_path = null;

      if (file) {
        const safeName = file.name
          .normalize('NFKD')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .replace(/^\.+|\.+$/g, '')
          .slice(-100) || 'screenshot';

        attachment_path = `${me.id}/${crypto.randomUUID()}-${safeName}`;

        set('ticketMessage', 'Uploading screenshot...');

        const { error } = await sbClient.storage
          .from('customer-care-attachments')
          .upload(attachment_path, file, {
            contentType: file.type,
            upsert: false
          });

        if (error) {
          set('ticketMessage', `Screenshot upload failed: ${error.message}`);
          return;
        }
      }

      set('ticketMessage', 'Submitting your ticket...');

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
        set('ticketMessage', `Could not submit ticket: ${error.message}`);
        return;
      }

      $('ticketForm').reset();

      set(
        'ticketMessage',
        `Ticket submitted successfully. Your ticket ID is ${data.ticket_code}.`
      );

      await loadMyTickets();
    } catch (error) {
      set('ticketMessage', error.message);
    }
  }

  async function getTicketReplies(ticket) {
    const [replyResult, signedResult] = await Promise.all([
      sbClient
        .from('customer_care_replies')
        .select('*')
        .eq('ticket_id', ticket.id)
        .order('created_at', { ascending: true }),

      ticket.attachment_path
        ? sbClient.storage
            .from('customer-care-attachments')
            .createSignedUrl(ticket.attachment_path, 3600)
        : Promise.resolve({ data: null, error: null })
    ]);

    if (replyResult.error) {
      console.warn(replyResult.error.message);
    }

    return ticketCard(
      ticket,
      replyResult.data || [],
      signedResult.data?.signedUrl || '',
      Boolean(ticket.archived_at)
    );
  }

  async function loadAdminTickets() {
    const activeArea = $('adminTickets');
    const archivedArea = $('archivedTickets');

    if (!activeArea) return;

    try {
      const { data: isAdmin, error: adminError } =
        await sbClient.rpc('is_gamingworld_admin');

      if (adminError || !isAdmin) {
        activeArea.textContent = 'Access denied. GamingWorld admins only.';
        if (archivedArea) archivedArea.textContent = 'Access denied.';
        return;
      }

      const { data: tickets, error } = await sbClient
        .from('customer_care_tickets')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        activeArea.textContent = error.message;
        return;
      }

      const activeTickets = (tickets || []).filter(t => !t.archived_at);
      const archivedTickets = (tickets || []).filter(t => !!t.archived_at);

      if (!activeTickets.length) {
        activeArea.innerHTML = '<p class="gw-empty">No active tickets.</p>';
      } else {
        const cards = await Promise.all(
          activeTickets.map(t => getTicketReplies(t))
        );
        activeArea.innerHTML = cards.join('');
      }

      if (archivedArea) {
        if (!archivedTickets.length) {
          archivedArea.innerHTML =
            '<p class="gw-empty">No archived tickets.</p>';
        } else {
          const cards = await Promise.all(
            archivedTickets.map(t => getTicketReplies(t))
          );
          archivedArea.innerHTML = cards.join('');
        }
      }

      bindAdminButtons();
    } catch (error) {
      activeArea.textContent = error.message;
    }
  }

  function bindAdminButtons() {
    document.querySelectorAll('[data-save-ticket]').forEach(button => {
      button.addEventListener('click', () => updateStatus(button.dataset.saveTicket));
    });

    document.querySelectorAll('[data-reply-ticket]').forEach(button => {
      button.addEventListener('click', () => sendReply(button.dataset.replyTicket));
    });

    document.querySelectorAll('[data-archive-ticket]').forEach(button => {
      button.addEventListener('click', () => archiveTicket(button.dataset.archiveTicket));
    });

    document.querySelectorAll('[data-restore-ticket]').forEach(button => {
      button.addEventListener('click', () => restoreTicket(button.dataset.restoreTicket));
    });
  }

  async function updateStatus(id) {
    try {
      const status = $(`status-${id}`)?.value;

      if (!['Pending', 'In Progress', 'Resolved'].includes(status)) {
        set(`adminMessage-${id}`, 'Invalid ticket status.');
        return;
      }

      const { error } = await sbClient
        .from('customer_care_tickets')
        .update({
          status,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .is('archived_at', null);

      if (error) {
        set(`adminMessage-${id}`, error.message);
        return;
      }

      await loadAdminTickets();
    } catch (error) {
      set(`adminMessage-${id}`, error.message);
    }
  }

  async function archiveTicket(id) {
    if (!confirm('Archive this resolved ticket? You can restore it later.')) {
      return;
    }

    try {
      const { data: ticket, error: readError } = await sbClient
        .from('customer_care_tickets')
        .select('status, archived_at')
        .eq('id', id)
        .single();

      if (readError) {
        set(`adminMessage-${id}`, readError.message);
        return;
      }

      if (ticket.status !== 'Resolved' || ticket.archived_at) {
        set(`adminMessage-${id}`, 'Only active resolved tickets can be archived.');
        return;
      }

      const { error } = await sbClient
        .from('customer_care_tickets')
        .update({
          archived_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .eq('status', 'Resolved')
        .is('archived_at', null);

      if (error) {
        set(`adminMessage-${id}`, error.message);
        return;
      }

      await loadAdminTickets();
    } catch (error) {
      set(`adminMessage-${id}`, error.message);
    }
  }

  async function restoreTicket(id) {
    if (!confirm('Restore this ticket to Active Tickets?')) return;

    try {
      const { error } = await sbClient
        .from('customer_care_tickets')
        .update({
          archived_at: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .not('archived_at', 'is', null);

      if (error) {
        set(`adminMessage-${id}`, error.message);
        return;
      }

      await loadAdminTickets();
    } catch (error) {
      set(`adminMessage-${id}`, error.message);
    }
  }

  async function sendReply(id) {
    try {
      const field = $(`reply-${id}`);
      const value = field?.value.trim();

      if (!value) {
        set(`adminMessage-${id}`, 'Write a reply first.');
        return;
      }

      const { data: auth, error: authError } =
        await sbClient.auth.getUser();

      if (authError || !auth.user) {
        set(`adminMessage-${id}`, 'Please log in again.');
        return;
      }

      const { data: ticket, error: ticketError } = await sbClient
        .from('customer_care_tickets')
        .select('user_id, ticket_code, archived_at')
        .eq('id', id)
        .single();

      if (ticketError) {
        set(`adminMessage-${id}`, ticketError.message);
        return;
      }

      if (ticket.archived_at) {
        set(`adminMessage-${id}`, 'Restore this ticket before replying.');
        return;
      }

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

      if (ticket.user_id !== auth.user.id) {
        const { error: noticeError } = await sbClient
          .from('notifications')
          .insert({
            user_id: ticket.user_id,
            sender_id: auth.user.id,
            type: 'customer_care',
            message: `GamingWorld Support replied to ticket ${ticket.ticket_code}.`
          });

        if (noticeError) {
          console.warn('Notification error:', noticeError.message);
        }
      }

      field.value = '';
      set(`adminMessage-${id}`, 'Reply sent.');

      await loadAdminTickets();
    } catch (error) {
      set(`adminMessage-${id}`, error.message);
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      if ($('ticketForm')) {
        $('ticketForm').addEventListener('submit', submitTicket);
        await loadMyTickets();
      }

      if ($('adminTickets')) {
        await loadAdminTickets();
      }
    } catch (error) {
      console.error(error);
      set('ticketMessage', error.message);
    }
  });
})();
