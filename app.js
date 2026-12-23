
// ==========================================
// GAMINGWORLD - MAIN JAVASCRIPT
// ==========================================

const SUPABASE_URL = "https://ijzjaqrspxsuixjjkuyg.supabase.co";

// Paste your Supabase PUBLISHABLE KEY between the quotes:
const SUPABASE_KEY = "sb_publishable_RNgTkXKdoUvlU-4gmII9zA_Y5YckBcV";

const sbClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      storage: window.localStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);


const SITE_URL = "https://yogiritaka.github.io/Gamingworld/";

let currentUser = null;
let currentProfile = null;

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function message(element, text) {
  if (element) element.textContent = text;
}

// Attachment helpers: preserve the original display name while using a safe storage name.
function safeStorageFilename(name) {
  const cleaned = String(name || "attachment")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^\.+|\.+$/g, "")
    .slice(-120);
  return cleaned || "attachment";
}

function setupAttachmentPicker(inputId, previewId, maxBytes, allowedMessage) {
  const input = document.getElementById(inputId);
  const preview = document.getElementById(previewId);
  if (!input || !preview || input.dataset.gwPickerReady) return;
  input.dataset.gwPickerReady = "1";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    preview.replaceChildren();
    if (!file) return;
    if (file.size > maxBytes) {
      alert(`File is too large. Maximum size: ${Math.round(maxBytes / 1024 / 1024)} MB.`);
      input.value = "";
      return;
    }
    const label = document.createElement("span");
    label.textContent = `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove / choose another";
    remove.addEventListener("click", () => {
      input.value = "";
      preview.replaceChildren();
      input.click();
    });
    preview.append(label, document.createTextNode(" "), remove);
  });
}

function avatarIcon(avatar) {
  const avatars = {
    Hero: "🦸",
    Ninja: "🥷",
    King: "👑",
    Dragon: "🐉",
    Gamer: "🎮"
  };
  return avatars[avatar] || "🎮";
}

const games = [
  "Minecraft",
  "Free Fire",
  "BGMI",
  "Roblox",
  "Fortnite",
  "Call of Duty",
  "GTA V",
  "Valorant"
];
const channelImages = {
  "Free Fire": "images/channel-banners/freefire.png",
  "BGMI": "images/channel-banners/bgmi.png",
  "Roblox": "images/channel-banners/roblox.png",
  "Fortnite": "images/channel-banners/fortnite.png",
  "Call of Duty": "images/channel-banners/call of duty.png",
  "GTA V": "images/channel-banners/gta v.png",
  "Valorant": "images/channel-banners/valorant.png",
  "moba legend": "images/channel-banners/moba_legend.png",
  "Elden ring": "images/channel-banners/elden_ring.png",
  "Minecraft": "images/channel-banners/default.png"
};
const defaultChannelImage = "images/channel-banners/default.png";
// ==========================================
// AUTHENTICATION
// ==========================================

async function renderAuthentication() {
  const area = document.getElementById("authArea");
  if (!area) return;

  if (currentUser) {
    area.innerHTML = `
      <p>Logged in as <strong>${safe(currentUser.email)}</strong></p>
      <button id="logoutButton">Logout</button>
    `;

    document.getElementById("logoutButton").onclick = logout;
    return;
  }

  area.innerHTML = `
    <h2>Login / Create Account</h2>

    <input id="authEmail" type="email" placeholder="Email address">

    <input id="authPassword" type="password" placeholder="Password">
    <div style="margin:14px 0;padding:12px;background:#17223b;border:1px solid #344568;border-radius:10px;color:#e8edff;line-height:1.6;">
      <label style="display:flex;gap:9px;align-items:flex-start;margin-bottom:10px;"><input id="authAgeConfirm" type="checkbox" style="width:auto;margin-top:4px;"><span>I confirm that I am 18 years of age or older.</span></label>
      <label style="display:flex;gap:9px;align-items:flex-start;"><input id="authPolicyAgree" type="checkbox" style="width:auto;margin-top:4px;"><span>I have read and agree to the <a href="policies.html#terms" target="_blank" rel="noopener">Terms of Service</a>, <a href="policies.html#privacy" target="_blank" rel="noopener">Privacy Policy</a>, and <a href="policies.html#community" target="_blank" rel="noopener">Community Guidelines</a>.</span></label>
      <p style="margin:9px 0 0;font-size:13px;"><a href="policies.html" target="_blank" rel="noopener">Read all GamingWorld Rules & Policies</a></p>
    </div>
    <button id="loginButton">Login</button>
    <button id="signupButton" class="secondary">Create Account</button>
    <button id="forgotPasswordButton" type="button">Forgot Password?</button>
    <p id="authMessage"></p>
  `;

  document.getElementById("loginButton").onclick = login;
  document.getElementById("signupButton").onclick = signup;
  document.getElementById("forgotPasswordButton").onclick = forgotPassword;
}

async function forgotPassword() {
  const email = document.getElementById("authEmail").value.trim();
  const output = document.getElementById("authMessage");

  if (!email) {
    message(output, "Please enter your email address first.");
    return;
  }

  const { error } = await sbClient.auth.resetPasswordForEmail(email, {
    redirectTo: SITE_URL + "reset-password.html"
  });

  if (error) {
    message(output, error.message);
  } else {
    message(output, "Password reset email sent! Check your Gmail inbox and Spam folder.");
  }
}

async function login() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const output = document.getElementById("authMessage");

  if (!email || !password) {
    message(output, "Enter your email and password.");
    return;
  }

  const { error } = await sbClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    message(output, error.message);
    return;
  }

  location.reload();
}


async function signup() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const output = document.getElementById("authMessage");

  if (!email || !password) {
    message(output, "Please enter your email and password.");
    return;
  }

  if (password.length < 6) {
    message(output, "Password must be at least 6 characters.");
    return;
  }
  const ageConfirmed = document.getElementById("authAgeConfirm")?.checked;
  const policiesAccepted = document.getElementById("authPolicyAgree")?.checked;
  if (!ageConfirmed || !policiesAccepted) {
    message(output, "Please confirm that you are 18+ and accept the Terms, Privacy Policy and Community Guidelines.");
    return;
  }
  message(output, "Creating your GamingWorld account...");

  const { data, error } = await sbClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: SITE_URL,
      data: {
        gamingworld_age_confirmed: true,
        gamingworld_terms_accepted: true,
        gamingworld_privacy_accepted: true,
        gamingworld_community_guidelines_accepted: true,
        gamingworld_policy_version: "1.0"
      }
    }
  });

  if (error) {
    message(output, error.message);
    return;
  }

  if (data.user && !data.session) {
    output.innerHTML = `
      <div style="background:#202b42;padding:18px;border-radius:12px;margin-top:15px;color:white;">
        <h3>📧 Check your email!</h3>
        <p>Your GamingWorld account has been created.</p>
        <p>We sent a verification email to:</p>
        <strong>${safe(email)}</strong>
        <p>Follow these steps:</p>
        <p>1. Open your Gmail inbox.</p>
        <p>2. Find the GamingWorld verification email.</p>
        <p>3. Click the Verify Email link.</p>
        <p>4. Return to GamingWorld and log in.</p>
        <p>Don't see it? Check your Spam folder.</p>
      </div>
    `;
  } else {
    message(output, "Your account was created successfully!");
  }
}

async function logout() {
  await sbClient.auth.signOut();
  location.reload();
}

// ==========================================
// PROFILE
// ==========================================

// PLAYER PROFILE 2.0 — live ranking and achievement data
async function getGamerProgress(userId) {
  const [pointsResult, rankResult, entriesResult] = await Promise.all([
    sbClient.from("challenge_points").select("points").eq("user_id", userId).maybeSingle(),
    sbClient.from("challenge_leaderboard").select("rank,points").eq("user_id", userId).maybeSingle(),
    sbClient.from("challenge_entries").select("id,challenge_id,posted_at,points_awarded", { count: "exact" }).eq("user_id", userId).eq("status", "approved").order("posted_at", { ascending: false }).limit(50)
  ]);
  const points = Number(pointsResult.data?.points || rankResult.data?.points || 0);
  const rank = rankResult.data?.rank ? Number(rankResult.data.rank) : null;
  const entries = entriesResult.data || [];
  const challengeIds = [...new Set(entries.map(entry => entry.challenge_id).filter(Boolean))];
  let streak = 0;
  if (challengeIds.length) {
    const { data: rounds } = await sbClient.from("weekly_challenges").select("id,starts_at").in("id", challengeIds);
    const weekStarts = [...new Set((rounds || []).map(round => {
      if (!round.starts_at) return null;
      const date = new Date(round.starts_at);
      const day = (date.getUTCDay() + 6) % 7;
      date.setUTCDate(date.getUTCDate() - day);
      date.setUTCHours(0, 0, 0, 0);
      return date.getTime();
    }).filter(Boolean))].sort((x, y) => x - y);
    let run = 0;
    let previous = null;
    for (const week of weekStarts) {
      run = previous !== null && week - previous === 7 * 24 * 60 * 60 * 1000 ? run + 1 : 1;
      streak = Math.max(streak, run);
      previous = week;
    }
  }
  const level = Math.max(1, Math.floor(points / 100) + 1);
  const badges = [];
  if (entries.length >= 1) badges.push({ icon: "🎯", name: "First Challenge", detail: "Completed a weekly challenge" });
  if (entries.length >= 5) badges.push({ icon: "⚔️", name: "Challenge Regular", detail: "Completed 5 weekly challenges" });
  if (entries.length >= 10) badges.push({ icon: "🏅", name: "Challenge Veteran", detail: "Completed 10 weekly challenges" });
  if (streak >= 3) badges.push({ icon: "🔥", name: "Weekly Warrior", detail: "Completed challenges in " + streak + " consecutive weeks" });
  if (points >= 100) badges.push({ icon: "⭐", name: "Rising Star", detail: "Earned 100 ranking points" });
  if (points >= 500) badges.push({ icon: "💎", name: "Elite Gamer", detail: "Earned 500 ranking points" });
  if (points >= 1000) badges.push({ icon: "👑", name: "Legend", detail: "Earned 1,000 ranking points" });
  return { points, rank, level, streak, completed: entriesResult.count ?? entries.length, entries, badges };
}
async function getChallengeHistory(entries) {
  const ids = [...new Set((entries || []).map(entry => entry.challenge_id).filter(Boolean))];
  if (!ids.length) return [];
  const { data } = await sbClient.from("weekly_challenges").select("id,game,title,starts_at").in("id", ids);
  const byId = new Map((data || []).map(challenge => [challenge.id, challenge]));
  return (entries || []).slice(0, 5).map(entry => ({ ...entry, challenge: byId.get(entry.challenge_id) }));
}

async function loadProfile() {
  if (!currentUser) return;

  const { data, error } = await sbClient
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return;
  }

  currentProfile = data;

  const area = document.getElementById("profileArea");
  if (!area) return;

  // Get real follower and following counts
  const { count: followers } = await sbClient
    .from("follows")
    .select("*", { count: "exact", head: true })
    .eq("following_id", currentUser.id);

  const { count: following } = await sbClient
    .from("follows")
    .select("*", { count: "exact", head: true })
    .eq("follower_id", currentUser.id);

  const gamerName = safe(data?.username || "New Gamer");
  const favoriteGame = safe(data?.favorite_game || "Not selected");
  const bio = safe(data?.bio || "Welcome to my GamingWorld profile!");
  const progress = await getGamerProgress(currentUser.id);
  const challengeHistory = await getChallengeHistory(progress.entries);

  area.innerHTML = `
    <div class="gw-dashboard">

      <div class="gw-profile-hero">
        <div class="gw-profile-cover"
          style="background-image:url('${safe(data?.banner_url || "")}')">
        </div>

        <div class="gw-profile-identity">
          <div class="gw-profile-avatar">
            ${data?.avatar_url
              ? `<img src="${safe(data.avatar_url)}" alt="Gamer avatar">`
              : `<span>${avatarIcon(data?.avatar)}</span>`}
          </div>

          <div class="gw-profile-name">
            <h2>${gamerName}</h2>
            <span class="gw-online-label">● GAMINGWORLD MEMBER</span>
            <p>${bio}</p>
          </div>

          <button id="editProfileButton" class="gw-edit-button">
            ✏️ Edit Profile
          </button>
        </div>
      </div>

      <section class="gw-profile-progress">
        <div class="gw-progress-heading"><div><span>🏆 PLAYER PROGRESS</span><h3>Your GamingWorld journey</h3></div><span class="gw-level-pill">LEVEL ${progress.level}</span></div>
        <div class="gw-progress-stats"><div><strong>${progress.rank ? "#" + progress.rank : "—"}</strong><small>Global Rank</small></div><div><strong>${progress.points.toLocaleString()}</strong><small>Lifetime Points</small></div><div><strong>${progress.completed}</strong><small>Challenges Completed</small></div><div><strong>${progress.streak}</strong><small>Best Weekly Streak</small></div></div>
        <div class="gw-progress-level"><div><span>Level ${progress.level}</span><span>${progress.points % 100}/100 XP to next level</span></div><div class="gw-progress-track"><span style="width:${progress.points % 100}%"></span></div></div>
        <h3>🏅 Achievement Badges</h3>
        <div class="gw-profile-badges">${progress.badges.length ? progress.badges.map(b => `<div class="gw-profile-badge"><span>${b.icon}</span><strong>${safe(b.name)}</strong><small>${safe(b.detail)}</small></div>`).join("") : "<p>Complete weekly challenges to unlock your first badge.</p>"}</div>
        <h3>📜 Recent Challenge History</h3>
        <div class="gw-challenge-history">${challengeHistory.length ? challengeHistory.map(item => `<div class="gw-history-item"><span>🎮</span><div><strong>${safe(item.challenge?.title || "Weekly Challenge")}</strong><small>${safe(item.challenge?.game || "Game")} · ${new Date(item.posted_at).toLocaleDateString()}</small></div><b>+${Number(item.points_awarded || 0)} pts</b></div>`).join("") : "<p>No approved challenge submissions yet. Join a weekly challenge to start your history.</p>"}</div>
      </section>
      <div class="gw-profile-stats">
        <div class="gw-stat-card">
          <span>👥</span>
          <strong>${followers || 0}</strong>
          <small>Followers</small>
        </div>

        <div class="gw-stat-card">
          <span>🎮</span>
          <strong>${following || 0}</strong>
          <small>Following</small>
        </div>

        <div class="gw-stat-card">
          <span>🏆</span>
          <strong>${favoriteGame}</strong>
          <small>Favourite Game</small>
        </div>
      </div>

      <div class="gw-profile-content">

        <section class="gw-dashboard-card">
          <h3>⚔️ Gaming Identity</h3>
          <p><strong>Gamer:</strong> ${gamerName}</p>
          <p><strong>Favourite Game:</strong> ${favoriteGame}</p>
          <p><strong>About Me:</strong> ${bio}</p>
        </section>

        <section class="gw-dashboard-card">
          <h3>🏅 Gamer Achievements</h3>
          <div class="gw-achievement-list">
            <div class="gw-achievement">
              <span>🎮</span>
              <strong>Gamer</strong>
              <small>GamingWorld Member</small>
            </div>
            <div class="gw-achievement">
              <span>🌟</span>
              <strong>Explorer</strong>
              <small>Profile Created</small>
            </div>
            <div class="gw-achievement">
              <span>🤝</span>
              <strong>Social Gamer</strong>
              <small>Connect with gamers</small>
            </div>
          </div>
        </section>

        <section class="gw-dashboard-card gw-favorite-card">
          <h3>🔥 Favourite Game</h3>
          <div class="gw-favorite-game">
            <span>🎯</span>
            <div>
              <strong>${favoriteGame}</strong>
              <small>Your selected favourite game</small>
            </div>
          </div>
        </section>

      </div>

      <section id="gwEditProfile" class="gw-dashboard-card gw-edit-panel" hidden>
        <h3>⚙️ Edit Your Gamer Profile</h3>

        <div class="gw-edit-cover">
          <div class="profile-upload-actions">
            <label for="profilePicture">📷 Change Photo</label>
            <label for="profileBanner">🖼️ Change Banner</label>
          </div>
        </div>

        <input type="file" id="profilePicture" accept="image/*" hidden>
        <input type="file" id="profileBanner" accept="image/*" hidden>

        <label>Gamer Name</label>
        <input id="gamerName" value="${gamerName}" placeholder="Enter gamer name">

        <label>Choose Avatar</label>
        <select id="gamerAvatar">
          ${["Hero", "Ninja", "King", "Dragon", "Gamer"].map(a =>
            `<option value="${a}" ${data?.avatar === a ? "selected" : ""}>${a}</option>`
          ).join("")}
        </select>

        <label>Favourite Game</label>
        <select id="favoriteGame">
          ${games.map(g =>
            `<option value="${g}" ${data?.favorite_game === g ? "selected" : ""}>${g}</option>`
          ).join("")}
        </select>

        <label>About Me</label>
        <textarea id="gamerBio" rows="4">${safe(data?.bio || "")}</textarea>

        <button id="saveProfileButton">💾 Save Profile</button>
        <p id="profileMessage"></p>
      </section>

    </div>
  `;

  document.getElementById("editProfileButton").onclick = () => {
    const editor = document.getElementById("gwEditProfile");
    editor.hidden = !editor.hidden;

    if (!editor.hidden) {
      editor.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  document.getElementById("saveProfileButton").onclick = saveProfile;
}


async function saveProfile() {
 const pictureFile = document.getElementById("profilePicture")?.files?.[0];

  const bannerInput = document.getElementById("profileBanner");
  const bannerFile = bannerInput?.files?.[0];
  
  const username = document.getElementById("gamerName").value.trim();
  const avatar = document.getElementById("gamerAvatar").value;
  const favorite_game = document.getElementById("favoriteGame").value;
  const bio = document.getElementById("gamerBio").value.trim();
  const output = document.getElementById("profileMessage");

  if (!username) {
    message(output, "Please enter a gamer name.");
    return;
  }
  const { data: existingUser, error: checkError } = await sbClient
  .from("profiles")
  .select("id")
  .ilike("username", username)
  .neq("id", currentUser.id)
  .maybeSingle();

if (checkError) {
  message(output, checkError.message);
  return;
}

if (existingUser) {
  message(output, "Username already taken. Please choose another.");
  return;
}
let avatarUrl = currentProfile?.avatar_url || null;

if (pictureFile) {
  if (!pictureFile.type.startsWith("image/")) {
    message(output, "Please select a valid image.");
    return;
  }

  if (pictureFile.size > 5 * 1024 * 1024) {
    message(output, "Image must be smaller than 5 MB.");
    return;
  }

  const fileName = `${currentUser.id}/${Date.now()}-${pictureFile.name}`;

  const { error: uploadError } = await sbClient.storage
    .from("profile-pictures")
    .upload(fileName, pictureFile);

  if (uploadError) {
    message(output, uploadError.message);
    return;
  }

  const { data: publicData } = sbClient.storage
    .from("profile-pictures")
    .getPublicUrl(fileName);

  avatarUrl = publicData.publicUrl;
}
  let bannerUrl = currentProfile?.banner_url || null;

if (bannerFile) {
  if (!bannerFile.type.startsWith("image/")) {
    message(output, "Please select a valid banner image.");
    return;
  }

  if (bannerFile.size > 5 * 1024 * 1024) {
    message(output, "Banner must be smaller than 5 MB.");
    return;
  }

  const bannerName = `${currentUser.id}/${Date.now()}-${bannerFile.name}`;

  const { error: bannerError } = await sbClient.storage
    .from("profile-banners")
    .upload(bannerName, bannerFile);

  if (bannerError) {
    message(output, bannerError.message);
    return;
  }

  const { data: bannerPublic } = sbClient.storage
    .from("profile-banners")
    .getPublicUrl(bannerName);

  bannerUrl = bannerPublic.publicUrl;
}
  const { error } = await sbClient
    .from("profiles")
    .upsert({
      id: currentUser.id,
      username,
      avatar,
      favorite_game,
      bio,
      avatar_url: avatarUrl,
      banner_url: bannerUrl
    });

  if (error) {
    message(output, error.message);
    return;
  }

  message(output, "Profile saved successfully!");
  loadProfile();
}

// ==========================================
// GAME CHANNELS
// ==========================================


async function loadChannels() {
  const grid = document.getElementById("channelGrid");

  if (grid) {
    const { data: approvedChannels, error } = await sbClient
      .from("gamingworld_channels")
      .select("name");

    if (error) {
      console.error("Could not load approved channels:", error.message);
    }

    const allGames = [...games];

    (approvedChannels || []).forEach(channel => {
      if (
        channel.name &&
        !allGames.some(game =>
          game.toLowerCase() === channel.name.toLowerCase()
        )
      ) {
        allGames.push(channel.name);
      }
    });

    const gameIcons = {
      "Minecraft": "images/channel-icon/default.png",
      "Free Fire": "images/channel-icon/freefire.png",
      "BGMI": "images/channel-icon/bgmi.png",
      "Roblox": "images/channel-icon/roblox.png",
      "Fortnite": "images/channel-icon/fortnite.png",
      "Call of Duty": "images/channel-icon/call%20of%20duty.png",
      "GTA V": "images/channel-icon/gta%20v.png",
      "Valorant": "images/channel-icon/valorant.png",
      "Moba Legend": "images/channel-icon/moba_legend.png",
      "Elden Ring": "images/channel-icon/elden_ring.png"
    };

    // Load visit and follower information
    const { data: visitData, error: visitError } = await sbClient
      .from("channel_visits")
      .select("game");

    const { data: followData, error: followError } = await sbClient
      .from("channel_follows")
      .select("user_id, game");

    if (visitError) {
      console.error("Could not load channel visits:", visitError.message);
    }

    if (followError) {
      console.error("Could not load channel follows:", followError.message);
    }

    const { data: { user } } = await sbClient.auth.getUser();

    const visitCounts = {};
    const followCounts = {};
    const myFollows = new Set();

    (visitData || []).forEach(item => {
      const game = item.game.toLowerCase();
      visitCounts[game] = (visitCounts[game] || 0) + 1;
    });

    (followData || []).forEach(item => {
      const game = item.game.toLowerCase();
      followCounts[game] = (followCounts[game] || 0) + 1;

      if (user && item.user_id === user.id) {
        myFollows.add(game);
      }
    });

    const channelPageSize = 15;
    let visibleChannelCount = channelPageSize;
    const loadMoreButton = document.getElementById("channelLoadMore");

    function displayChannels(searchText = "", resetCount = false) {
      if (resetCount) visibleChannelCount = channelPageSize;
      let filteredGames = allGames.filter(game =>
        game.toLowerCase().includes(searchText.toLowerCase())
      );

      const sortOption =
        document.getElementById("channelSort")?.value || "all";

      if (sortOption === "visited") {
        filteredGames.sort((a, b) =>
          (visitCounts[b.toLowerCase()] || 0) -
          (visitCounts[a.toLowerCase()] || 0)
        );
      }

      if (sortOption === "followers") {
        filteredGames.sort((a, b) =>
          (followCounts[b.toLowerCase()] || 0) -
          (followCounts[a.toLowerCase()] || 0)
        );
      }

      if (sortOption === "following") {
        filteredGames = filteredGames.filter(game =>
          myFollows.has(game.toLowerCase())
        );
      }

      const visibleGames = filteredGames.slice(0, visibleChannelCount);
      grid.innerHTML = visibleGames.map(game => {
        const matchedIcon = Object.entries(gameIcons).find(
          ([name]) =>
            name.trim().toLowerCase() === game.trim().toLowerCase()
        );

        return `
          <div class="channel-card">
            <img
              class="channel-icon"
              src="${matchedIcon ? matchedIcon[1] : 'images/channel-icon/default.png'}"
              alt="${safe(game)} icon"
            >
            <h3>${safe(game)}</h3>
            <p>Join the ${safe(game)} gaming community.</p>

            <div class="channel-stats">
            <span>👥 ${followCounts[game.toLowerCase()] || 0} Followers</span>
            <span>👁️ ${visitCounts[game.toLowerCase()] || 0} Visits</span>
        </div>
            <button onclick="openChannel('${safe(game)}')">
              Open Channel
            </button>
          </div>
        `;
      }).join("");

      if (filteredGames.length === 0) {
        grid.innerHTML =
          "<p>No channels found. Try another search or follow a game first.</p>";
      }

      if (loadMoreButton) {
        loadMoreButton.hidden = visibleChannelCount >= filteredGames.length;
        loadMoreButton.textContent = "View More Channels";
      }
    }

    if (loadMoreButton) {
      loadMoreButton.addEventListener("click", () => {
        visibleChannelCount += channelPageSize;
        displayChannels(searchInput?.value.trim() || "");
      });
    }

    const searchInput = document.getElementById("channelSearch");
    const sortSelect = document.getElementById("channelSort");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        displayChannels(searchInput.value.trim(), true);
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        displayChannels(searchInput?.value.trim() || "");
      });
    }

    displayChannels(searchInput?.value.trim() || "");
  }

  const params = new URLSearchParams(location.search);
  const selectedGame = params.get("game");

  if (selectedGame) {
    const title = document.getElementById("channelTitle");
    const description = document.getElementById("channelDescription");
    const image = document.getElementById("channelImage");

    if (title) title.textContent = "🎮 " + selectedGame;

    if (description) {
      description.textContent =
        "Welcome to the " + selectedGame + " channel!";
    }

    if (image) {
      const matchedImage = Object.entries(channelImages).find(
        ([name]) =>
          name.trim().toLowerCase() === selectedGame.trim().toLowerCase()
      );

      image.src = matchedImage
        ? matchedImage[1]
        : defaultChannelImage;

      image.alt = selectedGame + " channel cover";
    }
  }
}

async function openChannel(game) {
  if (sbClient) {
    const { data: { user } } = await sbClient.auth.getUser();

    const { error } = await sbClient
      .from("channel_visits")
      .insert({
        user_id: user?.id || null,
        game: game
      });

    if (error) {
      console.error("Could not record channel visit:", error.message);
    }
  }

  location.href = "channel.html?game=" + encodeURIComponent(game);
}
// ==========================================

window.loadMoreCommunityFeed = function() {
  const state = window.gwCommunityFeedPages, feed = document.getElementById("communityFeed");
  if (!state || !feed) return;
  const next = Math.min(state.shown + state.pageSize, state.items.length);
  const wrap = feed.querySelector(".gw-feed-more-wrap"); if (wrap) wrap.remove();
  feed.insertAdjacentHTML("beforeend", state.items.slice(state.shown, next).join(""));
  state.shown = next;
  if (state.shown < state.items.length) feed.insertAdjacentHTML("beforeend", '<div class="gw-feed-more-wrap"><button type="button" class="gw-feed-more" onclick="loadMoreCommunityFeed()">See more posts ↓</button><p class="gw-feed-count">Showing ' + state.shown + ' of ' + state.items.length + ' posts</p></div>');
};
window.loadMoreChannelFeed = function() {
  const state = window.gwChannelFeedPages, feed = document.getElementById("channelFeed");
  if (!state || !feed) return;
  const next = Math.min(state.shown + state.pageSize, state.items.length);
  const wrap = feed.querySelector(".gw-feed-more-wrap"); if (wrap) wrap.remove();
  feed.insertAdjacentHTML("beforeend", state.items.slice(state.shown, next).join(""));
  state.shown = next;
  if (state.shown < state.items.length) feed.insertAdjacentHTML("beforeend", '<div class="gw-feed-more-wrap"><button type="button" class="gw-feed-more" onclick="loadMoreChannelFeed()">View more posts ↓</button><p class="gw-feed-count">Showing ' + state.shown + ' of ' + state.items.length + ' posts</p></div>');
};

// COMMUNITY POSTS
// ==========================================


async function loadPosts() {
  const feed = document.getElementById("communityFeed");
  if (!feed) return;

  let html = "";
const { data: announcements } = await sbClient
  .from("announcements")
  .select("id, title, message, created_at")
  .order("created_at", { ascending: false });

if (announcements && announcements.length > 0) {
  html += `<div class="post-card">
    <h2>📢 GamingWorld Announcements</h2>
    ${announcements.map(a => `
      <div>
        <h3>${safe(a.title)}</h3>
        <p>${safe(a.message)}</p>
      </div>
    `).join("")}
  </div>`;
}
  if (currentUser) {
    html += `
      <div class="post-card">
        <h3>🎮 Create a Community Post</h3>

       <textarea id="postMessage" maxlength="5000"
          placeholder="Share your gaming moment, tips, clips, or news..."></textarea>

        <label for="postAttachment">📎 Add one photo, MP4 video, or PDF guide</label>
        <input id="postAttachment" type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf">
        <div id="postAttachmentPreview" class="gw-attachment-preview" aria-live="polite"></div>

        <small>Photo: up to 5 MB · MP4 video: up to 100 MB · PDF: up to 10 MB</small>

        <label for="postLink">🔗 Or share a website / YouTube / Twitch link</label>
        <input id="postLink" type="url" placeholder="https://...">

        <button id="publishPostButton">Publish Post</button>
        <p id="postMessageStatus"></p>
      </div>
    `;
  } else {
    html += `<p>Please log in to create posts.</p>`;
  }

  const { data: posts, error } = await sbClient
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    feed.innerHTML = html + "<p>Could not load posts: " + safe(error.message) + "</p>";
    return;
  }

  if (!posts || posts.length === 0) {
    html += "<p>No community posts yet. Be the first to post!</p>";
  } else {
    const postIds = posts.map(post => post.id);

    const [commentsResult, reactionsResult] = await Promise.all([
      sbClient
        .from("comments")
        .select("*")
        .in("post_id", postIds)
        .order("created_at", { ascending: true }),

      sbClient
        .from("post_reactions")
        .select("post_id, reaction, user_id")
        .in("post_id", postIds)
    ]);

    if (commentsResult.error || reactionsResult.error) {
      feed.innerHTML = html + "<p>Could not load comments or reactions.</p>";
      return;
    }

    const commentsByPost = {};
    const reactionsByPost = {};

    for (const comment of commentsResult.data || []) {
      if (!commentsByPost[comment.post_id]) {
        commentsByPost[comment.post_id] = [];
      }
      commentsByPost[comment.post_id].push(comment);
    }

    for (const reaction of reactionsResult.data || []) {
      if (!reactionsByPost[reaction.post_id]) {
        reactionsByPost[reaction.post_id] = [];
      }
      reactionsByPost[reaction.post_id].push(reaction);
    }

    const renderedCommunityPosts = [];
    for (const post of posts) {
      renderedCommunityPosts.push(await renderPost(
        post,
        commentsByPost[post.id] || [],
        reactionsByPost[post.id] || []
      ));
    }
    window.gwCommunityFeedPages = { items: renderedCommunityPosts, shown: Math.min(5, renderedCommunityPosts.length), pageSize: 5 };
    html += renderedCommunityPosts.slice(0, 5).join("");
    if (renderedCommunityPosts.length > 5) {
      html += '<div class="gw-feed-more-wrap"><button type="button" class="gw-feed-more" onclick="loadMoreCommunityFeed()">See more posts ↓</button><p class="gw-feed-count">Showing 5 of ' + renderedCommunityPosts.length + ' posts</p></div>';
    }
  }

  feed.innerHTML = html;

  setupAttachmentPicker("postAttachment", "postAttachmentPreview", 100 * 1024 * 1024);
  const publishButton = document.getElementById("publishPostButton");
  if (publishButton) publishButton.onclick = createPost;
}

async function createPost() {
  if (!currentUser) {
    alert("Please log in first.");
    return;
  }

  const game = null;
  const content = document.getElementById("postMessage")?.value.trim() || "";
  const file = document.getElementById("postAttachment")?.files?.[0] || null;
  const linkInput = document.getElementById("postLink");
  const rawLink = linkInput?.value.trim() || "";
  const output = document.getElementById("postMessageStatus");

  if (!content && !file && !rawLink) {
    message(output, "Write something or add an attachment/link first.");
    return;
  }

  if (file && rawLink) {
    message(output, "Please add either one file or one link, not both.");
    return;
  }

  let linkUrl = null;
  if (rawLink) {
    try {
      const parsed = new URL(rawLink);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      linkUrl = parsed.href;
    } catch {
      message(output, "Enter a valid website link beginning with https://");
      return;
    }
  }

  let imageUrl = null;
  let videoUrl = null;
  let docUrl = null;
  let docName = null;

  if (file) {
    let bucket = "";
    let maxSize = 0;

    if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      bucket = "post-images";
      maxSize = 5 * 1024 * 1024;
    } else if (file.type === "video/mp4") {
      bucket = "post-videos";
      maxSize = 100 * 1024 * 1024;
    } else if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      bucket = "post-files";
      maxSize = 10 * 1024 * 1024;
    } else {
      message(output, "Choose a JPG, PNG, WEBP image, MP4 video, or PDF file.");
      return;
    }

    if (file.size > maxSize) {
      message(output, `This file is too large. Maximum size: ${Math.round(maxSize / 1024 / 1024)} MB.`);
      return;
    }

    const cleanName = safeStorageFilename(file.name);
    const fileName = `${currentUser.id}/${crypto.randomUUID()}-${cleanName}`;

    message(output, "Uploading your attachment...");
    const { error: uploadError } = await sbClient.storage
      .from(bucket)
      .upload(fileName, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      message(output, "Upload failed: " + uploadError.message);
      return;
    }

    const { data: publicData } = sbClient.storage
      .from(bucket)
      .getPublicUrl(fileName);

    if (bucket === "post-images") imageUrl = publicData.publicUrl;
    if (bucket === "post-videos") videoUrl = publicData.publicUrl;
    if (bucket === "post-files") {
      docUrl = publicData.publicUrl;
      docName = file.name;
    }
  }

  message(output, "Publishing your post...");

  const { error } = await sbClient
    .from("posts")
    .insert({
      user_id: currentUser.id,
      username: currentProfile?.username || currentUser.email,
      game,
      message: content,
      image_url: imageUrl,
      video_url: videoUrl,
      doc_url: docUrl,
      doc_name: docName,
      link_url: linkUrl
    });

  if (error) {
    message(output, "Could not publish post: " + error.message);
    return;
  }

  document.getElementById("postMessage").value = "";
  document.getElementById("postAttachment").value = "";
  document.getElementById("postLink").value = "";

  message(output, "Your post was published!");
  await loadPosts();
}


async function renderPost(post, commentsData = null, reactionsData = null) {
  const isOwner = currentUser && currentUser.id === post.user_id;

  let comments = commentsData;
  let reactions = reactionsData;

  // Keep compatibility with individual game channel pages.
  if (comments === null) {
    const result = await sbClient
      .from("comments")
      .select("*")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true });

    comments = result.data || [];
  }

  if (reactions === null) {
    const result = await sbClient
      .from("post_reactions")
      .select("reaction, user_id")
      .eq("post_id", post.id);

    reactions = result.data || [];
  }

  const likeCount = reactions.filter(
    r => r.reaction === "like"
  ).length;

  const dislikeCount = reactions.filter(
    r => r.reaction === "dislike"
  ).length;

  const myReaction = reactions.find(
    r => r.user_id === currentUser?.id
  )?.reaction;

  let commentHTML = comments.map(comment => `
    <p>
      <strong>${safe(comment.username)}</strong>:
      ${safe(comment.message)}
      ${currentUser && currentUser.id === comment.user_id
        ? `<button onclick="deleteComment('${comment.id}')">Delete</button>`
        : ""}
    </p>
  `).join("");

  return `
    <div class="post-card" id="post-${post.id}">
      <h3>${safe(post.username)}</h3>
      ${post.game ? `<p>🎮 ${safe(post.game)}</p>` : ""}
      <p>${safe(post.message)}</p>

      ${post.image_url ? `
        <img
          src="${safe(post.image_url)}"
          alt="Gaming screenshot"
          class="channel-post-image"
          style="width:100%; max-width:500px; height:auto; border-radius:12px; margin:12px 0;"
        >
      ` : ""}

      ${post.video_url ? `
        <video
          controls
          preload="metadata"
          playsinline
          style="width:100%; max-width:500px; border-radius:12px; margin:12px 0;"
        >
          <source src="${safe(post.video_url)}" type="video/mp4">
          Your browser does not support video playback.
        </video>
      ` : ""}

      ${post.doc_url ? `
        <div class="post-attachment" style="margin:12px 0;padding:12px;border:1px solid #526da8;border-radius:10px;">
          📄 <strong>${safe(post.doc_name || "PDF guide")}</strong>
          <a href="${safe(post.doc_url)}" target="_blank" rel="noopener noreferrer">Open PDF</a>
        </div>
      ` : ""}

      ${post.link_url ? `
        <p class="post-shared-link" style="margin:12px 0;">
          🔗 <a href="${safe(post.link_url)}" target="_blank" rel="noopener noreferrer">${safe(post.link_url)}</a>
        </p>
      ` : ""}

      <div class="post-reactions" id="reactions-${post.id}">
        <button
          onclick="reactToPost('${post.id}', 'like')"
          style="${myReaction === 'like' ? 'background:#276b45;' : ''}"
        >
          ❤️ ${likeCount}
        </button>

        <button
          onclick="reactToPost('${post.id}', 'dislike')"
          style="${myReaction === 'dislike' ? 'background:#853b45;' : ''}"
        >
          👎 ${dislikeCount}
        </button>
      </div>

      ${isOwner
        ? `<button onclick="deletePost('${post.id}')">Delete Post</button>`
        : ""}

      <div class="comments">
        <h4>Comments</h4>
        ${commentHTML}

        ${currentUser ? `
          <input id="comment-${post.id}" placeholder="Write a comment">
          <button onclick="addComment('${post.id}')">Comment</button>
        ` : ""}
      </div>
    </div>
  `;
}



async function reactToPost(postId, reaction) {
  if (!currentUser) {
    alert("Please log in first.");
    return;
  }

  const buttons = document.querySelectorAll(
    `#reactions-${postId} button`
  );
  buttons.forEach(button => button.disabled = true);

  // Get the post owner.
  const { data: post, error: postError } = await sbClient
    .from("posts")
    .select("user_id, username")
    .eq("id", postId)
    .single();

  if (postError || !post) {
    alert("Could not find this post.");
    buttons.forEach(button => button.disabled = false);
    return;
  }

  // Save the reaction.
  const { error } = await sbClient
    .from("post_reactions")
    .upsert({
      post_id: postId,
      user_id: currentUser.id,
      reaction: reaction
    }, {
      onConflict: "post_id,user_id"
    });

  if (error) {
    alert(error.message);
    buttons.forEach(button => button.disabled = false);
    return;
  }

  // Notify the post owner, but not when reacting to your own post.
  if (post.user_id !== currentUser.id) {
    const username = currentProfile?.username || "A gamer";
    const isLike = reaction === "like";

    const { error: notificationError } = await sbClient
      .from("notifications")
      .insert({
        user_id: post.user_id,
        sender_id: currentUser.id,
        post_id: postId,
        type: isLike ? "like" : "dislike",
        message: isLike
          ? `${username} liked your post.`
          : `${username} disliked your post.`
      });

    if (notificationError) {
      console.error("Reaction notification error:", notificationError);
    }
  }

  await loadChannelFeed();
  await loadPosts();
}

async function addComment(postId) {
  const input = document.getElementById("comment-" + postId);
  const content = input.value.trim();

  if (!content) return;

  if (!currentUser) {
    alert("Please log in first.");
    return;
  }

  const { error } = await sbClient
    .from("comments")
    .insert({
      post_id: postId,
      user_id: currentUser.id,
      username: currentProfile?.username || currentUser.email,
      message: content
    });

  if (error) {
    alert(error.message);
    return;
  }

  input.value = "";

  // Fetch comments only for this post.
  const { data: comments, error: fetchError } = await sbClient
    .from("comments")
    .select("*")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (fetchError) {
    console.error(fetchError.message);
    return;
  }

  const commentsArea = document.querySelector(
    `#post-${postId} .comments`
  );

  if (commentsArea) {
    const commentHTML = (comments || []).map(comment => `
      <p>
        <strong>${safe(comment.username)}</strong>:
        ${safe(comment.message)}
        ${currentUser && currentUser.id === comment.user_id
          ? `<button onclick="deleteComment('${comment.id}')">Delete</button>`
          : ""}
      </p>
    `).join("");

    commentsArea.innerHTML = `
      <h4>Comments</h4>
      ${commentHTML}
      <input id="comment-${postId}" placeholder="Write a comment">
      <button onclick="addComment('${postId}')">Comment</button>
    `;
  }
}


async function deleteComment(commentId) {
  if (!confirm("Delete this comment?")) return;

  const { error } = await sbClient
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("user_id", currentUser.id);

  if (error) alert(error.message);
  else loadPosts();
}

async function deletePost(postId) {
  if (!confirm("Delete this post?")) return;

  const { error } = await sbClient
    .from("posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", currentUser.id);

  if (error) alert(error.message);
  else loadPosts();
}

// ==========================================
// COMMUNITY GAMERS AND FOLLOWING
// ==========================================


async function loadCommunityGamers() {
  const area = document.getElementById("gamersList");
  if (!area) return;

  const { data: profiles, error } = await sbClient
    .from("profiles")
    .select("*")
    .order("username");

  if (error) {
    area.textContent = error.message;
    return;
  }

  if (!profiles || profiles.length === 0) {
    area.textContent = "No gamers found yet.";
    return;
  }

  const gamerCards = [];

  for (const gamer of profiles) {
    if (currentUser && gamer.id === currentUser.id) continue;

    const { data: counts } = await sbClient.rpc(
      "get_follow_counts",
      { target_user_id: gamer.id }
    );

    const followerCount = counts?.[0]?.followers_count ?? 0;
    const followingCount = counts?.[0]?.following_count ?? 0;

    let following = false;
    let blocked = false;

    if (currentUser) {
      const { data: existing } = await sbClient
        .from("follows")
        .select("id")
        .eq("follower_id", currentUser.id)
        .eq("following_id", gamer.id)
        .maybeSingle();

      following = !!existing;

      const { data: blockRecord } = await sbClient
        .from("user_blocks")
        .select("blocker_id")
        .eq("blocker_id", currentUser.id)
        .eq("blocked_id", gamer.id)
        .maybeSingle();

      blocked = !!blockRecord;
    }

    gamerCards.push(`
      <div class="gamer-card"
        onclick="location.href='gamer-profile.html?user=${encodeURIComponent(gamer.id)}'"
        style="cursor:pointer;">

        <h3>${avatarIcon(gamer.avatar)} ${safe(gamer.username)}</h3>

        <p>Favourite game: ${safe(gamer.favorite_game || "Not selected")}</p>
        <p>Followers: ${followerCount}</p>
        <p>Following: ${followingCount}</p>

        <p>👤 View Gamer Profile →</p>

        ${currentUser ? `
          <button onclick="event.stopPropagation(); toggleFollow('${gamer.id}', ${following})">
            ${following ? "Unfollow" : "Follow"}
          </button>

          <button onclick="event.stopPropagation(); toggleBlock('${gamer.id}', ${blocked})">
            ${blocked ? "Unblock" : "Block"}
          </button>
        ` : `<p>Log in to follow or block gamers.</p>`}
      </div>
    `);
  }

  let shown = Math.min(12, gamerCards.length);
  const renderGamerMore = () => {
    area.innerHTML = gamerCards.slice(0, shown).join("");
    if (shown < gamerCards.length) {
      const wrap = document.createElement("div");
      wrap.className = "gw-feed-more-wrap gw-gamers-more-wrap";
      wrap.innerHTML = '<button type="button" class="gw-feed-more">View more gamers ↓</button><p class="gw-feed-count"></p>';
      wrap.querySelector(".gw-feed-count").textContent = "Showing " + shown + " of " + gamerCards.length + " gamers";
      wrap.querySelector("button").onclick = () => { shown = Math.min(shown + 12, gamerCards.length); renderGamerMore(); };
      area.appendChild(wrap);
    }
  };
  if (gamerCards.length) renderGamerMore();
  else area.innerHTML = "<p>No other gamers found.</p>";
}

async function toggleFollow(gamerId, following) {
  if (!currentUser) return;

  let result;

  if (following) {
    result = await sbClient
      .from("follows")
      .delete()
      .eq("follower_id", currentUser.id)
      .eq("following_id", gamerId);
  } else {
    result = await sbClient
      .from("follows")
      .insert({
        follower_id: currentUser.id,
        following_id: gamerId
      });
  }

  if (result.error) {
    alert(result.error.message);
    return;
  }

  loadCommunityGamers();
}
async function toggleBlock(gamerId, blocked) {
  if (!currentUser) return;

  let result;

  if (blocked) {
    result = await sbClient
      .from("user_blocks")
      .delete()
      .eq("blocker_id", currentUser.id)
      .eq("blocked_id", gamerId);
  } else {
    result = await sbClient
      .from("user_blocks")
      .insert({
        blocker_id: currentUser.id,
        blocked_id: gamerId
      });
  }

  if (result.error) {
    alert(result.error.message);
    return;
  }

  loadCommunityGamers();
}
window.toggleGamerProfileFollow = async function(gamerId, following) {
  if (!currentUser) {
    alert("Please log in to follow gamers.");
    return;
  }

  let result;

  if (following) {
    result = await sbClient
      .from("follows")
      .delete()
      .eq("follower_id", currentUser.id)
      .eq("following_id", gamerId);
  } else {
    result = await sbClient
      .from("follows")
      .insert({
        follower_id: currentUser.id,
        following_id: gamerId
      });
  }

  if (result.error) {
    alert(result.error.message);
    return;
  }

  await loadGamerProfile();
};

// ==========================================
// NOTIFICATIONS
// ==========================================

// ==========================================
// NOTIFICATIONS
// ==========================================

async function loadNotificationSettings() {
  const area = document.getElementById("notificationSettings");
  if (!area || !currentUser) return;

  const { data, error } = await sbClient
    .from("notification_settings")
    .select("*")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) {
    area.textContent = error.message;
    return;
  }

  const settings = {
    all_enabled: true,
    likes_enabled: true,
    comments_enabled: true,
    followers_enabled: true,
    channel_posts_enabled: true,
    private_messages_enabled: true,
    ...data
  };

  area.innerHTML = `
    <label>
      <input type="checkbox" id="all_enabled"
        ${settings.all_enabled ? "checked" : ""}>
      All Notifications
    </label>

    <label>
      <input type="checkbox" id="likes_enabled"
        ${settings.likes_enabled ? "checked" : ""}>
      Likes
    </label>

    <label>
      <input type="checkbox" id="comments_enabled"
        ${settings.comments_enabled ? "checked" : ""}>
      Comments
    </label>

    <label>
      <input type="checkbox" id="followers_enabled"
        ${settings.followers_enabled ? "checked" : ""}>
      New Followers
    </label>

    <label>
      <input type="checkbox" id="channel_posts_enabled"
        ${settings.channel_posts_enabled ? "checked" : ""}>
      Channel Posts
    </label>

    <label>
      <input type="checkbox" id="private_messages_enabled"
        ${settings.private_messages_enabled ? "checked" : ""}>
      Private Messages
    </label>

    <div class="save-settings-row">
      <button id="saveNotificationSettings">Save Settings</button>
    </div>

    <p id="settingsMessage"></p>
  `;

  document.getElementById("all_enabled").onchange = event => {
    [
      "likes_enabled",
      "comments_enabled",
      "followers_enabled",
      "channel_posts_enabled",
      "private_messages_enabled"
    ].forEach(id => {
      document.getElementById(id).disabled =
        !event.target.checked;
    });
  };

  if (!settings.all_enabled) {
    [
      "likes_enabled",
      "comments_enabled",
      "followers_enabled",
      "channel_posts_enabled",
      "private_messages_enabled"
    ].forEach(id => {
      document.getElementById(id).disabled = true;
    });
  }

  document.getElementById("saveNotificationSettings").onclick =
    saveNotificationSettings;
}

async function saveNotificationSettings() {
  if (!currentUser) return;

  const settings = {
    user_id: currentUser.id,
    all_enabled: document.getElementById("all_enabled").checked,
    likes_enabled: document.getElementById("likes_enabled").checked,
    comments_enabled: document.getElementById("comments_enabled").checked,
    followers_enabled: document.getElementById("followers_enabled").checked,
    channel_posts_enabled: document.getElementById("channel_posts_enabled").checked,
    private_messages_enabled: document.getElementById("private_messages_enabled").checked
  };

  const { error } = await sbClient
    .from("notification_settings")
    .upsert(settings, { onConflict: "user_id" });

  message(
    document.getElementById("settingsMessage"),
    error ? error.message : "Notification settings saved!"
  );
}

function getNotificationCategory(notification) {
  const type = String(notification.type || "").toLowerCase();
  const text = String(notification.message || "").toLowerCase();

  if (
    type === "private_message" ||
    type === "message" ||
    text.includes("private message") ||
    text.includes("sent you a message")
  ) {
    return "privateMessages";
  }

  if (type.includes("like") || text.includes("liked")) {
    return "likes";
  }

  if (type.includes("comment") || text.includes("commented")) {
    return "comments";
  }

  if (type.includes("follow") || text.includes("followed you")) {
    return "followers";
  }

  // Customer Care alerts are displayed in the general notifications feed.
  if (type.includes("customer_care") || text.includes("support ticket")) {
    return "channelPosts";
  }

  return "channelPosts";
}

async function loadNotifications() {
  const area = document.getElementById("notificationsList");
  if (!area) return;

  if (!currentUser) {
    area.innerHTML = "<p>Please log in to see your notifications.</p>";
    return;
  }

  const { data, error } = await sbClient
    .from("notifications")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    area.innerHTML = "<p>" + safe(error.message) + "</p>";
    return;
  }

  const containers = {
    likes: document.getElementById("likesNotifications"),
    comments: document.getElementById("commentsNotifications"),
    followers: document.getElementById("followersNotifications"),
    channelPosts: document.getElementById("channelPostsNotifications"),
    privateMessages: document.getElementById("privateMessagesNotifications")
  };

  const grouped = {
    likes: [],
    comments: [],
    followers: [],
    channelPosts: [],
    privateMessages: []
  };

  (data || []).forEach(notification => {
    const category = getNotificationCategory(notification);
    grouped[category].push(notification);
  });

  Object.keys(grouped).forEach(category => {
    const container = containers[category];
    if (!container) return;

    const notifications = grouped[category];

    if (notifications.length === 0) {
      container.innerHTML = "<p>No notifications yet.</p>";
      return;
    }

    container.innerHTML = notifications.map(notification => `
      <div class="notification-card">
        <p>
          <a href="#"
            onclick="openNotification('${notification.id}'); return false;">
            ${safe(notification.message)}
          </a>
        </p>

        <small>
          ${new Date(notification.created_at).toLocaleString()}
        </small>

        ${notification.read_at
          ? "<p>✓ Read</p>"
          : `<button onclick="markNotificationRead('${notification.id}')">
               Mark as Read
             </button>`}

        <button onclick="deleteNotification('${notification.id}')">
          Delete
        </button>
      </div>
    `).join("");
  });

  await updateUnreadNotificationCount();
}

async function markNotificationRead(id) {
  if (!currentUser) return;

  const { error } = await sbClient
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadNotifications();
}

async function openNotification(notificationId) {
  if (!currentUser) return;

  const { data: notification, error } = await sbClient
    .from("notifications")
    .select("*")
    .eq("id", notificationId)
    .eq("user_id", currentUser.id)
    .single();

  if (error || !notification) {
    alert("Could not find this notification.");
    return;
  }

  if (!notification.read_at) {
    await sbClient
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", currentUser.id);
  }

  if (String(notification.type || "").toLowerCase() === "customer_care") {
    location.href = "customer-care.html";
    return;
  }

  if (
    getNotificationCategory(notification) === "privateMessages" &&
    notification.sender_id
  ) {
    location.href =
      "chat.html?user=" + encodeURIComponent(notification.sender_id);
    return;
  }

  if (!notification.post_id) {
    alert("This notification is not linked to a post.");
    await loadNotifications();
    return;
  }

  const { data: post, error: postError } = await sbClient
    .from("posts")
    .select("id, game")
    .eq("id", notification.post_id)
    .single();

  if (postError || !post) {
    alert("This post may have been deleted.");
    await loadNotifications();
    return;
  }

  location.href =
    "channel.html?game=" +
    encodeURIComponent(post.game) +
    "#post-" + post.id;
}


// ==========================================
// START GAMINGWORLD
// ==========================================
async function updateUnreadNotificationCount() {
  const links = document.querySelectorAll(
    'a[href="notifications.html"]'
  );

  if (!links.length) return;

  // Create a badge in each Notifications menu link.
  const badges = Array.from(links).map(link => {
    let badge = link.querySelector(".unread-notification-count");

    if (!badge) {
      badge = document.createElement("span");
      badge.className = "unread-notification-count";
      link.appendChild(document.createTextNode(" "));
      link.appendChild(badge);
    }

    return badge;
  });

  if (!currentUser) {
    badges.forEach(badge => badge.hidden = true);
    return;
  }

  const { count, error } = await sbClient
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", currentUser.id)
    .is("read_at", null);

  if (error) {
    console.error("Unread notification count error:", error);
    return;
  }

  badges.forEach(badge => {
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = !count;
  });
}
async function startGamingWorld() {
  if (!window.supabase || SUPABASE_KEY.includes("PASTE_YOUR")) {
    console.error("Please add your Supabase publishable key to app.js.");
    return;
  }

  const { data, error } = await sbClient.auth.getUser();

  if (error) console.error(error);

  currentUser = data?.user || null;

  await renderAuthentication();

  await updateUnreadNotificationCount();

  if (currentUser) {
    await loadProfile();
    await loadChannelFollowStatus();
    await loadNotificationSettings();
    subscribeToNotificationUpdates();
  }

  await loadChannels();
  await loadPosts();
  await loadCommunityGamers();
  await loadNotifications();
}
function openChannelRequest() {
  const existingForm = document.getElementById("channelRequestModal");

  if (existingForm) {
    existingForm.style.display = "flex";
    return;
  }

  const modal = document.createElement("div");
  modal.id = "channelRequestModal";
  modal.className = "channel-request-modal";
modal.style.cssText = `
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.85);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 99999;
  padding: 20px;
`;
  modal.innerHTML = `
    <div class="channel-request-box" style="background:#171d2d; border:1px solid #526da8; border-radius:14px; padding:25px; width:100%; max-width:450px; color:white; box-sizing:border-box;">
      <h2>🎮 Request a New Channel</h2>

      <label>Channel name</label>
      <input id="requestedChannelName"
             type="text"
             placeholder="Example: Black Myth Wukong"
             maxlength="50">

      <label>Why do you want this channel? (Optional)</label>
      <textarea id="requestedChannelReason"
                placeholder="Tell us about your request..."
                maxlength="300"></textarea>

      <button onclick="submitChannelRequest()">
        Submit Request
      </button>

      <button onclick="document.getElementById('channelRequestModal').remove()">
        Cancel
      </button>
    </div>
  `;

  document.body.appendChild(modal);
}
async function submitChannelRequest() {
  const name = document.getElementById("requestedChannelName").value.trim();
  const reason = document.getElementById("requestedChannelReason").value.trim();

  if (!name) {
    alert("Please enter a channel name.");
    return;
  }

  const { data: { user }, error: userError } =
    await sbClient.auth.getUser();

  if (userError || !user) {
    alert("Please sign in before requesting a channel.");
    return;
  }

  const existingChannel = games.find(game => {
  const gameName = typeof game === "string" ? game : game?.name;
  return gameName && gameName.toLowerCase() === name.toLowerCase();
});

  if (existingChannel) {
    alert("This channel already exists on GamingWorld!");
    return;
  }

  const { error } = await sbClient
    .from("channel_requests")
    .insert({
      user_id: user.id,
      channel_name: name,
      reason: reason || null
    });

  if (error) {
    alert("Request failed: " + error.message);
    return;
  }

  alert("Your channel request has been submitted!");

  document.getElementById("channelRequestModal").remove();
}

async function loadAdminRequests() {
  const container = document.getElementById("adminRequests");
  if (!container) return;

  const { data: { user }, error: authError } =
    await sbClient.auth.getUser();

  if (authError || !user) {
    container.innerHTML = "<p>Please sign in to continue.</p>";
    return;
  }

  const { data: isAdmin, error: adminError } =
    await sbClient.rpc("is_gamingworld_admin");

  if (adminError || !isAdmin) {
    container.innerHTML = "<p>Access denied. Admins only.</p>";
    return;
  }

  const { data: requests, error } = await sbClient
    .from("channel_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    container.innerHTML = "<p>Could not load requests: " +
      error.message + "</p>";
    return;
  }

  if (!requests || requests.length === 0) {
    container.innerHTML = "<p>No channel requests yet.</p>";
    return;
  }

  container.innerHTML = requests.map(request => `
    <div class="channel-request-box" style="margin:15px 0; color:white;">
      <h3>${escapeHTML(request.channel_name)}</h3>
      <p>${escapeHTML(request.reason || "No reason provided")}</p>
      <p>Status: ${escapeHTML(request.status)}</p>
      ${request.status === "pending" ? `
        <button onclick="approveChannelRequest(${request.id})">
          Approve
        </button>
        <button onclick="rejectChannelRequest(${request.id})">
          Reject
        </button>
      ` : ""}
    </div>
  `).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

async function approveChannelRequest(requestId) {
  if (!confirm("Approve this channel request?")) return;

  const { error } = await sbClient.rpc("approve_channel_request", {
    request_id: requestId
  });

  if (error) {
    alert("Approval failed: " + error.message);
    return;
  }

  alert("Channel approved successfully!");
  loadAdminRequests();
}

async function rejectChannelRequest(requestId) {
  if (!confirm("Reject this channel request?")) return;

  const { error } = await sbClient.rpc("reject_channel_request", {
    request_id: requestId
  });

  if (error) {
    alert("Rejection failed: " + error.message);
    return;
  }

  alert("Request rejected.");
  loadAdminRequests();
}

if (!document.getElementById("chatArea")) {
  startGamingWorld();
}

async function loadChannelFeed() {
  const feed = document.getElementById("channelFeed");
  if (!feed) return;

  const params = new URLSearchParams(location.search);
  const selectedGame = params.get("game");

  if (!selectedGame) {
    feed.innerHTML = "<p>No game selected.</p>";
    return;
  }

  const { data: posts, error } = await sbClient
    .from("posts")
    .select("*")
    .eq("game", selectedGame)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Channel posts error:", error.message);
    feed.innerHTML = "<p>Could not load channel posts.</p>";
    return;
  }

  if (!posts || posts.length === 0) {
    feed.innerHTML = "<p>No posts yet. Be the first to share something!</p>";
    return;
  }

const renderedChannelPosts = [];
for (const post of posts) renderedChannelPosts.push(await renderPost(post));
window.gwChannelFeedPages = { items: renderedChannelPosts, shown: Math.min(5, renderedChannelPosts.length), pageSize: 5 };
feed.innerHTML = renderedChannelPosts.slice(0, 5).join("");
if (renderedChannelPosts.length > 5) {
  feed.insertAdjacentHTML("beforeend", '<div class="gw-feed-more-wrap"><button type="button" class="gw-feed-more" onclick="loadMoreChannelFeed()">View more posts ↓</button><p class="gw-feed-count">Showing 5 of ' + renderedChannelPosts.length + ' posts</p></div>');
}

if (location.hash) {
  let targetPost = document.querySelector(location.hash);
  while (!targetPost && window.gwChannelFeedPages.shown < renderedChannelPosts.length) {
    loadMoreChannelFeed();
    targetPost = document.querySelector(location.hash);
  }
  if (targetPost) targetPost.scrollIntoView({ behavior: "smooth" });
  }
}

loadChannelFeed();


window.createChannelPost = async function() {
  const messageInput = document.getElementById("channelPostMessage");
  const imageInput = document.getElementById("channelPostImage");
  const videoInput = document.getElementById("channelPostVideo");

  const message = messageInput.value.trim();
  const imageFile = imageInput.files[0];
  const videoFile = videoInput.files[0];

  if (!message && !imageFile && !videoFile) {
    alert("Write something or select an image/video!");
    return;
  }

  if (imageFile && videoFile) {
    alert("Please select either an image or a video, not both.");
    return;
  }

  const { data: { user }, error: userError } =
    await sbClient.auth.getUser();

  if (userError || !user) {
    alert("Please sign in to publish a post.");
    return;
  }

  const { data: profile } = await sbClient
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single();

  const username = profile?.username || "Gamer";
  const params = new URLSearchParams(location.search);
  const selectedGame = params.get("game");

  let imageUrl = null;
  let videoUrl = null;

  if (imageFile) {
    if (!imageFile.type.startsWith("image/")) {
      alert("Please select a valid image.");
      return;
    }

    if (imageFile.size > 5 * 1024 * 1024) {
      alert("Image must be smaller than 5 MB.");
      return;
    }

    const fileName = `${user.id}/${crypto.randomUUID()}-${safeStorageFilename(imageFile.name)}`;

    const { error } = await sbClient.storage
      .from("post-images")
      .upload(fileName, imageFile);

    if (error) {
      alert("Image upload failed: " + error.message);
      return;
    }

    const { data } = sbClient.storage
      .from("post-images")
      .getPublicUrl(fileName);

    imageUrl = data.publicUrl;
  }

  if (videoFile) {
    if (videoFile.type !== "video/mp4") {
      alert("Please select an MP4 video.");
      return;
    }

    if (videoFile.size > 100 * 1024 * 1024) {
      alert("Video must be smaller than 100 MB.");
      return;
    }

    const fileName = `${user.id}/${crypto.randomUUID()}-${safeStorageFilename(videoFile.name)}`;

    const { error } = await sbClient.storage
      .from("post-videos")
      .upload(fileName, videoFile);

    if (error) {
      alert("Video upload failed: " + error.message);
      return;
    }

    const { data } = sbClient.storage
      .from("post-videos")
      .getPublicUrl(fileName);

    videoUrl = data.publicUrl;
  }

  const { error } = await sbClient
    .from("posts")
    .insert({
      user_id: user.id,
      username,
      game: selectedGame,
      message,
      image_url: imageUrl,
      video_url: videoUrl
    });

  if (error) {
    alert("Could not publish post: " + error.message);
    return;
  }

  messageInput.value = "";
  imageInput.value = "";
  videoInput.value = "";

  alert("Your post was published!");
  await loadChannelFeed();
};

// Add removable selection controls to the channel composer when it is present.
if (document.getElementById("channelPostImage")) {
  const image = document.getElementById("channelPostImage");
  const video = document.getElementById("channelPostVideo");
  if (image && !document.getElementById("channelImagePreview")) {
    const box = document.createElement("div"); box.id = "channelImagePreview"; image.insertAdjacentElement("afterend", box);
  }
  if (video && !document.getElementById("channelVideoPreview")) {
    const box = document.createElement("div"); box.id = "channelVideoPreview"; video.insertAdjacentElement("afterend", box);
  }
  setupAttachmentPicker("channelPostImage", "channelImagePreview", 5 * 1024 * 1024);
  setupAttachmentPicker("channelPostVideo", "channelVideoPreview", 100 * 1024 * 1024);
}

if (document.getElementById("adminRequests")) {
  loadAdminRequests();
};


function subscribeToChannelUpdates() {
  const params = new URLSearchParams(location.search);
  const selectedGame = params.get("game");

  if (!selectedGame) return;

  const channel = sbClient.channel("channel-feed-" + selectedGame);

  // Listen for new posts, updated posts, and deleted posts
  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "posts"
    },
    (payload) => {
      const changedGame =
        payload.new?.game || payload.old?.game;

      if (changedGame === selectedGame) {
        loadChannelFeed();
      }
    }
  );

  // Listen for likes
  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "post_likes"
    },
    () => {
      loadChannelFeed();
    }
  );

  // Listen for comments
  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "comments"
    },
    () => {
      loadChannelFeed();
    }
  );

  channel.subscribe();
}

if (document.getElementById("channelFeed")) {
  subscribeToChannelUpdates();
}
function subscribeToGamerUpdates() {
  const area = document.getElementById("gamersList");
  if (!area) return;

  sbClient
    .channel("gamer-follow-updates")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "follows"
      },
      () => {
        loadCommunityGamers();
      }
    )
    .subscribe();
}

if (document.getElementById("gamersList")) {
  subscribeToGamerUpdates();
}
function subscribeToNotificationUpdates() {
  if (!currentUser) return;

  const channel = sbClient.channel(
    "notification-updates-" + currentUser.id
  );

  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "notifications",
      filter: "user_id=eq." + currentUser.id
    },
    () => {
      updateUnreadNotificationCount();

      if (document.getElementById("notificationsList")) {
        loadNotifications();
      }
    }
  );

  channel.on(
    "postgres_changes",
    {
      event: "DELETE",
      schema: "public",
      table: "notifications"
    },
    () => {
      updateUnreadNotificationCount();

      if (document.getElementById("notificationsList")) {
        loadNotifications();
      }
    }
  );

  channel.subscribe();
}
async function deleteNotification(id) {
  if (!currentUser) return;

  const { error } = await sbClient
    .from("notifications")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadNotifications();
}

async function markAllNotificationsRead() {
  if (!currentUser) return;

  const { error } = await sbClient
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", currentUser.id)
    .is("read_at", null);

  if (error) {
    alert(error.message);
    return;
  }

  await loadNotifications();
}

async function deleteReadNotifications() {
  if (!currentUser) return;
  if (!confirm("Delete all read notifications?")) return;

  const { error } = await sbClient
    .from("notifications")
    .delete()
    .eq("user_id", currentUser.id)
    .not("read_at", "is", null);

  if (error) {
    alert(error.message);
    return;
  }

  await loadNotifications();
}

async function clearAllNotifications() {
  if (!currentUser) return;
  if (!confirm("Delete all your notifications? This cannot be undone.")) return;

  const { error } = await sbClient
    .from("notifications")
    .delete()
    .eq("user_id", currentUser.id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadNotifications();
}
async function loadChannelFollowStatus() {
  const button = document.getElementById("followChannelBtn");
  if (!button) return;

  const params = new URLSearchParams(location.search);
  const game = params.get("game");

  if (!currentUser) {
    button.textContent = "Login to Follow";
    button.disabled = true;
    return;
  }

  const { data, error } = await sbClient
    .from("channel_follows")
    .select("id")
    .eq("user_id", currentUser.id)
    .eq("game", game)
    .maybeSingle();
if (error) {
  console.error("Channel follow status error:", error);
  button.textContent = "Try Again";
  button.disabled = false;
  alert("Could not check channel follow status: " + error.message);
  return;
}
button.disabled = false;
  button.textContent = data ? "Unfollow Channel" : "Follow Channel";
}

window.toggleChannelFollow = async function() {
  try {
    if (!currentUser) {
      alert("Please log in first.");
      return;
    }

    const params = new URLSearchParams(location.search);
    const game = params.get("game");

    if (!game) {
      alert("Game name is missing from the URL.");
      return;
    }

    const { data, error: checkError } = await sbClient
      .from("channel_follows")
      .select("id")
      .eq("user_id", currentUser.id)
      .eq("game", game)
      .maybeSingle();

    if (checkError) throw checkError;

    if (data) {
      const { error } = await sbClient
        .from("channel_follows")
        .delete()
        .eq("user_id", currentUser.id)
        .eq("game", game);

      if (error) throw error;
    } else {
      const { error } = await sbClient
        .from("channel_follows")
        .insert({
          user_id: currentUser.id,
          game: game
        });

      if (error) throw error;
    }

    await loadChannelFollowStatus();

  } catch (error) {
    alert("Channel follow error: " + error.message);
  }
};

if (document.getElementById("followChannelBtn")) {
  loadChannelFollowStatus();
}

async function loadGamerProfile() {
  const area = document.getElementById("gamerProfile");
  if (!area) return;

  const params = new URLSearchParams(location.search);
  const gamerId = params.get("user");

  if (!gamerId) {
    area.textContent = "Gamer not found.";
    return;
  }

  const { data: gamer, error } = await sbClient
    .from("profiles")
    .select("*")
    .eq("id", gamerId)
    .single();

  if (error || !gamer) {
    area.textContent = "Could not load this gamer profile.";
    return;
  }

  const { data: counts } = await sbClient.rpc(
    "get_follow_counts",
    { target_user_id: gamer.id }
  );

  const followers = counts?.[0]?.followers_count ?? 0;
  const following = counts?.[0]?.following_count ?? 0;
  const progress = await getGamerProgress(gamer.id);
  const challengeHistory = await getChallengeHistory(progress.entries);
  let isFollowing = false;

if (currentUser && currentUser.id !== gamer.id) {
  const { data: existingFollow } = await sbClient
    .from("follows")
    .select("id")
    .eq("follower_id", currentUser.id)
    .eq("following_id", gamer.id)
    .maybeSingle();

  isFollowing = !!existingFollow;
}

  area.innerHTML = `
    <div class="gamer-profile-banner"
      style="background-image:url('${gamer.banner_url || ""}')">
    </div>

    <div class="gamer-profile-card">
      <div class="gamer-profile-avatar">
        ${gamer.avatar_url
          ? `<img src="${safe(gamer.avatar_url)}" alt="Profile picture">`
          : avatarIcon(gamer.avatar)}
      </div>

      <h1>${safe(gamer.username || "Gamer")}</h1>

      <p>🎮 Favourite Game: ${safe(gamer.favorite_game || "Not selected")}</p>

      <p>👥 Followers: ${followers}</p>
      <p>⭐ Following: ${following}</p>

${currentUser && currentUser.id !== gamer.id ? `
  <button onclick="toggleGamerProfileFollow('${gamer.id}', ${isFollowing})">
    ${isFollowing ? "Unfollow" : "➕ Follow"}
  </button>
` : ""}
<button onclick="openPrivateChat('${gamer.id}')">
  💬 Message
</button>
${currentUser && currentUser.id !== gamer.id ? `
  <button onclick="reportPlayer('${gamer.id}')">
    🚩 Report Player
  </button>
` : ""}
      <section class="gw-profile-progress gw-public-progress">
        <div class="gw-progress-heading"><div><span>🏆 PLAYER PROGRESS</span><h3>GamingWorld Stats</h3></div><span class="gw-level-pill">LEVEL ${progress.level}</span></div>
        <div class="gw-progress-stats"><div><strong>${progress.rank ? "#" + progress.rank : "—"}</strong><small>Global Rank</small></div><div><strong>${progress.points.toLocaleString()}</strong><small>Lifetime Points</small></div><div><strong>${progress.completed}</strong><small>Challenges Completed</small></div></div>
        <div class="gw-progress-level"><div><span>Level ${progress.level}</span><span>${progress.points % 100}/100 XP to next level</span></div><div class="gw-progress-track"><span style="width:${progress.points % 100}%"></span></div></div>
        <h3>🏅 Achievement Badges</h3>
        <div class="gw-profile-badges">${progress.badges.length ? progress.badges.map(b => `<div class="gw-profile-badge"><span>${b.icon}</span><strong>${safe(b.name)}</strong><small>${safe(b.detail)}</small></div>`).join("") : "<p>Weekly challenge badges will appear here.</p>"}</div>
        <h3>📜 Recent Challenge History</h3>
        <div class="gw-challenge-history">${challengeHistory.length ? challengeHistory.map(item => `<div class="gw-history-item"><span>🎮</span><div><strong>${safe(item.challenge?.title || "Weekly Challenge")}</strong><small>${safe(item.challenge?.game || "Game")} · ${new Date(item.posted_at).toLocaleDateString()}</small></div><b>+${Number(item.points_awarded || 0)} pts</b></div>`).join("") : "<p>No approved challenge submissions yet.</p>"}</div>
      </section>
      <h3>About Me</h3>
      <p>${safe(gamer.bio || "This gamer hasn't added a bio yet.")}</p>
    </div>
  `;
}

if (document.getElementById("gamerProfile")) {
  loadGamerProfile();
}

window.openPrivateChat = function(gamerId) {
  if (!currentUser) {
    alert("Please log in to send private messages.");
    return;
  }

  if (currentUser.id === gamerId) {
    alert("You cannot message yourself.");
    return;
  }

  location.href = "chat.html?user=" + encodeURIComponent(gamerId);
};

let activeChatUser = null;
let chatSubscription = null;

async function loadPrivateChat() {
  const area = document.getElementById("chatArea");
  if (!area) return;

  if (!currentUser) {
    area.textContent = "Please log in to use private chat.";
    return;
  }

  const params = new URLSearchParams(location.search);
  const otherUserId = params.get("user");

  if (!otherUserId || otherUserId === currentUser.id) {
    area.textContent = "Invalid chat.";
    return;
  }

  activeChatUser = otherUserId;

  const { data: gamer, error } = await sbClient
    .from("profiles")
    .select("username, avatar, avatar_url")
    .eq("id", otherUserId)
    .single();

  if (error || !gamer) {
    area.textContent = "Could not find this gamer.";
    return;
  }

  area.innerHTML = `
    <h2>
      ${gamer.avatar_url
        ? `<img src="${safe(gamer.avatar_url)}" style="width:40px;height:40px;border-radius:50%;object-fit:cover;vertical-align:middle;">`
        : avatarIcon(gamer.avatar)}
      ${safe(gamer.username)}
    </h2>
<div style="text-align:right;margin:10px 0;">
  <button type="button" onclick="clearFullChat()">
    🗑️ Clear Full Chat
  </button>
</div>
    <div id="chatMessages" style="
      height:550px;
      overflow-y:auto;
      padding:15px;
      background:#101329;
      border-radius:12px;
      margin:15px 0;
    ">
      Loading messages...
    </div>

<form id="chatForm" style="display:flex;gap:10px;align-items:center;">
  <button
    type="button"
    id="chatAttachButton"
    title="Attach photo, video or file"
    style="font-size:24px;padding:10px 15px;"
  >＋</button>

  <input
    type="file"
    id="chatFile"
    accept="image/*,video/*,.pdf,.doc,.docx,.txt"
    hidden
  >
  <div id="chatAttachmentPreview" class="gw-attachment-preview" aria-live="polite" style="flex-basis:100%;"></div>

  <input
    id="chatInput"
    type="text"
    maxlength="2000"
    placeholder="Write a private message..."
    style="flex:1;"
  >

  <button type="submit">Send</button>
</form>

  `;

  await loadChatMessages();

  document.getElementById("chatForm").onsubmit = sendPrivateMessage;
const attachButton = document.getElementById("chatAttachButton");
const chatFile = document.getElementById("chatFile");

attachButton.onclick = () => chatFile.click();

chatFile.onchange = () => {
  const file = chatFile.files[0];
  const preview = document.getElementById("chatAttachmentPreview");
  if (preview) preview.replaceChildren();
  if (!file) { attachButton.textContent = "＋"; return; }
  if (file.size > 50 * 1024 * 1024) {
    alert("File size must be 50 MB or less.");
    chatFile.value = "";
    return;
  }
  attachButton.textContent = "✓";
  attachButton.title = file.name;
  if (preview) {
    const label = document.createElement("span");
    label.textContent = `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
    const remove = document.createElement("button");
    remove.type = "button"; remove.textContent = "Remove / choose another";
    remove.onclick = () => { chatFile.value = ""; preview.replaceChildren(); attachButton.textContent = "＋"; attachButton.title = "Attach photo, video or file"; chatFile.click(); };
    preview.append(label, document.createTextNode(" "), remove);
  }
};
  if (chatSubscription) {
    await sbClient.removeChannel(chatSubscription);
  }

chatSubscription = sbClient
  .channel("private-chat-" + currentUser.id + "-" + otherUserId)
  .on("postgres_changes", {
    event: "INSERT",
    schema: "public",
    table: "messages"
  }, (payload) => {
    const msg = payload.new;

    if (
      (msg.sender_id === currentUser.id && msg.recipient_id === activeChatUser) ||
      (msg.sender_id === activeChatUser && msg.recipient_id === currentUser.id)
    ) {
      loadChatMessages();
    }
  })
  .subscribe();
}

async function loadChatMessages() {
  if (!activeChatUser || !currentUser) return;

  const area = document.getElementById("chatMessages");
  if (!area) return;

  const { data: messages, error } = await sbClient
    .from("messages")
    .select("*")
    .or(
      `and(sender_id.eq.${currentUser.id},recipient_id.eq.${activeChatUser}),and(sender_id.eq.${activeChatUser},recipient_id.eq.${currentUser.id})`
    )
    .order("created_at", { ascending: true });

  if (error) {
    area.textContent = error.message;
    return;
  }


const visibleMessages = (messages || []).filter(message =>
  message.sender_id === currentUser.id
    ? !message.deleted_for_sender
    : !message.deleted_for_recipient
);

const renderedMessages = await Promise.all(visibleMessages.map(async message => {
  let attachmentHTML = "";

  if (message.attachment_path) {
    const { data, error } = await sbClient.storage
      .from("chat-attachments")
      .createSignedUrl(message.attachment_path, 3600);

    if (!error && data?.signedUrl) {
      const url = data.signedUrl;
      const name = safe(message.attachment_name || "Attachment");

      if (message.attachment_type?.startsWith("image/")) {
        attachmentHTML = `
          <a href="${url}" target="_blank" rel="noopener">
            <img src="${url}" alt="${name}"
              style="max-width:100%;max-height:400px;width:auto;height:auto;object-fit:contain;display:block;border-radius:12px;margin-top:8px;">
          </a>`;
      } else if (message.attachment_type?.startsWith("video/")) {
        attachmentHTML = `
          <video controls preload="metadata"
            style="max-width:100%;max-height:400px;width:auto;height:auto;object-fit:contain;display:block;border-radius:12px;margin-top:8px;">
            <source src="${url}" type="${safe(message.attachment_type)}">
          </video>`;
      } else {
        attachmentHTML = `
          <a href="${url}" target="_blank" rel="noopener"
            style="display:block;margin-top:8px;color:#d5c5ff;">
            📎 ${name}
          </a>`;
      }
    }
  }
return `
  <div class="chat-message-row ${message.sender_id === currentUser.id ? "own" : "other"}">
    <div class="chat-message-bubble ${message.sender_id === currentUser.id ? "own-bubble" : "other-bubble"}">
      ${message.content ? safe(message.content) : ""}
      ${attachmentHTML}
    </div>

    <button
      type="button"
      class="chat-delete-button"
      title="Delete message"
      aria-label="Delete message"
      onclick="deletePrivateMessage('${message.id}')"
    >🗑</button>
  </div>`;
}));
area.innerHTML = renderedMessages.join("") || "<p>No messages yet. Say hello!</p>";


  area.scrollTop = area.scrollHeight;

  const { error: readError } = await sbClient
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("sender_id", activeChatUser)
    .eq("recipient_id", currentUser.id)
    .is("read_at", null);

  if (readError) console.error(readError);
}
async function clearFullChat() {
  if (!activeChatUser || !currentUser) return;

  if (!confirm("Clear this entire conversation from your account?")) {
    return;
  }

  const { error } = await sbClient.rpc("clear_private_chat", {
    p_other_user_id: activeChatUser
  });

  if (error) {
    alert("Could not clear chat: " + error.message);
    return;
  }

  await loadChatMessages();
  alert("Chat cleared successfully!");
}
async function deletePrivateMessage(messageId) {
  if (!confirm("Delete this message from your chat only?")) return;

  const { error } = await sbClient.rpc("hide_private_message", {
    p_message_id: messageId
  });

  if (error) {
    alert("Could not delete message: " + error.message);
    return;
  }

  await loadChatMessages();
}
async function sendPrivateMessage(event) {
  event.preventDefault();

  const input = document.getElementById("chatInput");
  const fileInput = document.getElementById("chatFile");
  const attachButton = document.getElementById("chatAttachButton");

  const content = input.value.trim();
  const file = fileInput?.files[0];

  if (!content && !file) return;
  if (!activeChatUser || !currentUser) return;

  let attachment = {};

  if (file) {
    if (file.size > 50 * 1024 * 1024) {
      alert("File size must be 50 MB or less.");
      return;
    }

    const allowedTypes = [
      "image/",
      "video/",
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ];

    const allowed = allowedTypes.some(type =>
      type.endsWith("/")
        ? file.type.startsWith(type)
        : file.type === type
    );

    if (!allowed) {
      alert("This file type is not supported.");
      return;
    }

    const safeName = safeStorageFilename(file.name);
    const filePath = `${currentUser.id}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await sbClient.storage
      .from("chat-attachments")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) {
      alert("File upload failed: " + uploadError.message);
      return;
    }

    attachment = {
      attachment_path: filePath,
      attachment_type: file.type,
      attachment_name: file.name,
      attachment_size: file.size
    };
  }

  const { error } = await sbClient
    .from("messages")
    .insert({
      sender_id: currentUser.id,
      recipient_id: activeChatUser,
      content: content || null,
      ...attachment
    });

  if (error) {
    alert("Message sending failed: " + error.message);
    return;
  }

  input.value = "";
  fileInput.value = "";
  document.getElementById("chatAttachmentPreview")?.replaceChildren();

  if (attachButton) {
    attachButton.textContent = "＋";
    attachButton.title = "Attach photo, video or file";
  }

}

if (document.getElementById("chatArea")) {
  startGamingWorld().then(() => {
    loadPrivateChat();
  });
}

async function loadAdminUsers() {
  const area = document.getElementById("adminUsers");
  if (!area) return;

  const { data: isAdmin, error: adminError } =
    await sbClient.rpc("is_gamingworld_admin");

  if (adminError || !isAdmin) {
    area.textContent = "Access denied. Admins only.";
    return;
  }

  const { data: users, error } =
    await sbClient.rpc("admin_list_users");

  if (error) {
    area.textContent = error.message;
    return;
  }

  if (!users || users.length === 0) {
    area.textContent = "No users found.";
    return;
  }

  area.innerHTML = users.map(user => `
    <div class="gamer-card">
      <h3>${escapeHTML(user.username || "Gamer")}</h3>
      <p>Game: ${escapeHTML(user.favorite_game || "Not selected")}</p>
      <p>Status: ${user.is_banned ? "Banned" : "Active"}</p>
      <button onclick="adminToggleBan('${user.user_id}', ${!user.is_banned})">
        ${user.is_banned ? "Unban Player" : "Ban Player"}
      </button>
    </div>
  `).join("");
}

async function adminToggleBan(userId, banStatus) {
  const action = banStatus ? "ban" : "unban";

  if (!confirm(`Are you sure you want to ${action} this player?`)) return;

  const { error } = await sbClient.rpc("admin_set_user_ban", {
    target_user: userId,
    ban_status: banStatus
  });

  if (error) {
    alert(error.message);
    return;
  }

  alert(`Player ${action}ned successfully.`);
  loadAdminUsers();
}
async function loadAdminAnnouncements() {
  const area = document.getElementById("adminAnnouncements");
  if (!area) return;

  const { data: isAdmin, error: adminError } =
    await sbClient.rpc("is_gamingworld_admin");

  if (adminError || !isAdmin) {
    area.textContent = "Access denied. Admins only.";
    return;
  }

  area.innerHTML = `
    <h3>📢 Publish Announcement</h3>
    <input id="announcementTitle" placeholder="Announcement title">
    <textarea id="announcementMessage" placeholder="Write your announcement"></textarea>
    <button onclick="publishAnnouncement()">Publish</button>
    <hr>
    <h3>Published Announcements</h3>
    <div id="announcementList">Loading...</div>
  `;

  const { data, error } = await sbClient
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  const list = document.getElementById("announcementList");

  if (error) {
    list.textContent = error.message;
    return;
  }

  list.innerHTML = data.length
    ? data.map(a => `
        <div class="gamer-card">
          <h3>${safe(a.title)}</h3>
          <p>${safe(a.message)}</p>
          <button onclick="deleteAnnouncement(${a.id})">Delete</button>
        </div>
      `).join("")
    : "No announcements yet.";
}

async function publishAnnouncement() {
  const title = document.getElementById("announcementTitle").value.trim();
  const messageText = document.getElementById("announcementMessage").value.trim();

  if (!title || !messageText) {
    alert("Enter a title and message.");
    return;
  }

  const { error } = await sbClient.from("announcements").insert({
    title,
    message: messageText,
    created_by: currentUser.id
  });

  if (error) {
    alert(error.message);
    return;
  }

  alert("Announcement published!");
  loadAdminAnnouncements();
}

async function deleteAnnouncement(id) {
  if (!confirm("Delete this announcement?")) return;

  const { error } = await sbClient
    .from("announcements")
    .delete()
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  loadAdminAnnouncements();
}
async function loadAdminReports() {
  const area = document.getElementById("adminReports");
  if (!area) return;

  const { data: isAdmin } = await sbClient.rpc("is_gamingworld_admin");

  if (!isAdmin) {
    area.textContent = "Access denied. Admins only.";
    return;
  }

  const { data: reports, error } = await sbClient
    .from("player_reports")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    area.textContent = error.message;
    return;
  }

  if (!reports.length) {
    area.textContent = "No reports yet.";
    return;
  }

  const userIds = [...new Set(
    reports.flatMap(r => [r.reporter_id, r.reported_user_id]).filter(Boolean)
  )];

  const { data: profiles } = await sbClient
    .from("profiles")
    .select("id, username")
    .in("id", userIds);

  const names = Object.fromEntries(
    (profiles || []).map(p => [p.id, p.username])
  );

  area.innerHTML = reports.map(r => `
    <div class="gamer-card">
      <h3>Report #${r.id}</h3>
      <p>Reported by: ${safe(names[r.reporter_id] || "Unknown")}</p>
      <p>Reported player: ${safe(names[r.reported_user_id] || "Unknown")}</p>
      <p>Reason: ${safe(r.reason)}</p>
      <p>Details: ${safe(r.details || "None")}</p>
      <p>Status: ${safe(r.status)}</p>
      <button onclick="updateReportStatus(${r.id}, 'reviewed')">Mark Reviewed</button>
      <button onclick="updateReportStatus(${r.id}, 'resolved')">Resolve</button>
    </div>
  `).join("");
}

async function updateReportStatus(id, status) {
  const { error } = await sbClient
    .from("player_reports")
    .update({ status })
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  loadAdminReports();
}
async function reportPlayer(gamerId) {
  if (!currentUser) {
    alert("Please log in first.");
    return;
  }

  const reason = prompt(
    "Why are you reporting this player?\n\n1. Harassment\n2. Abuse\n3. Spam\n4. Inappropriate behaviour\n5. Other"
  );

  if (!reason) return;

  const details = prompt("Add more details (optional):") || "";

  const { error } = await sbClient
    .from("player_reports")
    .insert({
      reporter_id: currentUser.id,
      reported_user_id: gamerId,
      reason,
      details
    });

  if (error) {
    alert(error.message);
    return;
  }

  alert("Report submitted successfully. Thank you.");
}
async function loadAdminStats() {
  const area = document.getElementById("adminStats");
  if (!area) return;

  const { data, error } = await sbClient.rpc("admin_get_statistics");

  if (error) {
    area.textContent = error.message;
    return;
  }

  area.innerHTML = `
    <div class="gamer-card">
      <h3>🎮 Registered Gamers</h3>
      <h2>${data.gamers}</h2>
    </div>
    <div class="gamer-card">
      <h3>📰 Total Posts</h3>
      <h2>${data.posts}</h2>
    </div>
    <div class="gamer-card">
      <h3>💬 Total Comments</h3>
      <h2>${data.comments}</h2>
    </div>
    <div class="gamer-card">
      <h3>🚩 Total Reports</h3>
      <h2>${data.reports}</h2>
    </div>
    <div class="gamer-card">
      <h3>🚫 Banned Players</h3>
      <h2>${data.banned}</h2>
    </div>
    <div class="gamer-card">
      <h3>📢 Announcements</h3>
      <h2>${data.announcements}</h2>
    </div>
  `;
}
async function loadAdminModerators() {
  const area = document.getElementById("adminModerators");
  if (!area) return;

  const { data: isAdmin } = await sbClient.rpc("is_gamingworld_admin");

  if (!isAdmin) {
    area.textContent = "Access denied. Admins only.";
    return;
  }

  const { data: moderators, error } = await sbClient
    .from("gamingworld_moderators")
    .select("user_id, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    area.textContent = error.message;
    return;
  }

  const ids = moderators.map(m => m.user_id);
  const { data: profiles } = ids.length
    ? await sbClient.from("profiles").select("id, username").in("id", ids)
    : { data: [] };

  const names = Object.fromEntries(
    (profiles || []).map(p => [p.id, p.username])
  );

  area.innerHTML = `
    <h3>Appoint a Moderator</h3>
    <input id="moderatorUserId" placeholder="Enter player's user ID">
    <button onclick="setModerator()">Appoint</button>
    <h3>Current Moderators</h3>
    ${moderators.length ? moderators.map(m => `
      <div class="gamer-card">
        <p>${safe(names[m.user_id] || "Unknown Gamer")}</p>
        <button onclick="removeModerator('${m.user_id}')">Remove Moderator</button>
      </div>
    `).join("") : "No moderators yet."}
  `;
}

async function setModerator() {
  const userId = document.getElementById("moderatorUserId").value.trim();
  if (!userId) return alert("Enter the player's user ID.");

  const { error } = await sbClient.rpc("admin_set_moderator", {
    target_user: userId,
    make_moderator: true
  });

  if (error) return alert(error.message);

  alert("Moderator appointed!");
  loadAdminModerators();
}

async function removeModerator(userId) {
  if (!confirm("Remove this moderator?")) return;

  const { error } = await sbClient.rpc("admin_set_moderator", {
    target_user: userId,
    make_moderator: false
  });

  if (error) return alert(error.message);

  alert("Moderator removed.");
  loadAdminModerators();
}
async function loadAdminModeration() {
  const area = document.getElementById("adminModeration");
  if (!area) return;

  const { data, error } = await sbClient.rpc("admin_get_moderation");

  if (error) {
    area.textContent = error.message;
    return;
  }

  area.innerHTML = `
    <h3>📰 Community Posts (${data.posts.length})</h3>
    ${data.posts.map(p => `
      <div class="gamer-card">
        <h3>${safe(p.username || "Gamer")}</h3>
      <p>${safe(p.message || "")}</p>
      <p>Game: ${safe(p.game || "Not selected")}</p>

       ${p.image_url ? `
         <img src="${safe(p.image_url)}"
            style="max-width:300px;width:100%;border-radius:10px;">
        ` : ""}

       ${p.video_url ? `
       <video controls style="max-width:300px;width:100%;border-radius:10px;">
        <source src="${safe(p.video_url)}" type="video/mp4">
        </video>
          ` : ""}
       ${p.doc_url ? `<p>📄 <a href="${safe(p.doc_url)}" target="_blank" rel="noopener noreferrer">${safe(p.doc_name || "PDF guide")}</a></p>` : ""}
       ${p.link_url ? `<p>🔗 <a href="${safe(p.link_url)}" target="_blank" rel="noopener noreferrer">${safe(p.link_url)}</a></p>` : ""}
        <button onclick="adminDeletePost(${p.id})">Delete Post</button>
      </div>
    `).join("")}

    <h3>💬 Comments (${data.comments.length})</h3>
    ${data.comments.map(c => `
      <div class="gamer-card">
        <h3>${safe(c.username || "Gamer")}</h3>
        <p>${safe(c.message || "")}</p>
        <button onclick="adminDeleteComment(${c.id})">Delete Comment</button>
      </div>
    `).join("")}
  `;
}

async function adminDeletePost(id) {
  if (!confirm("Delete this post and its comments?")) return;

  const { error } = await sbClient.rpc("admin_delete_post", {
    target_post: id
  });

  if (error) return alert(error.message);

  alert("Post deleted.");
  loadAdminModeration();
}

async function adminDeleteComment(id) {
  if (!confirm("Delete this comment?")) return;

  const { error } = await sbClient.rpc("admin_delete_comment", {
    target_comment: id
  });

  if (error) return alert(error.message);

  alert("Comment deleted.");
  loadAdminModeration();
}
