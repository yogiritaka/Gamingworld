// GamingWorld global ranking panel
(async function loadGlobalRanking() {
  const area = document.getElementById("globalRankingPanel");
  if (!area) return;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  area.innerHTML = '<p>Loading global rankings…</p>';
  try {
    const { data, error } = await sbClient
      .from("challenge_leaderboard")
      .select("user_id,username,points,rank")
      .order("points", { ascending: false })
      .order("rank", { ascending: true })
      .limit(50);
    if (error) throw error;
    if (!data || !data.length) {
      area.innerHTML = '<p>No ranking points yet. Complete a weekly challenge to claim the first place!</p>';
      return;
    }
    const { data: authData } = await sbClient.auth.getUser();
    const myId = authData?.user?.id;
    const mine = data.find(row => row.user_id === myId);
    area.innerHTML = `
      <div class="gw-ranking-summary">
        <div><strong>🌍 Global leaderboard</strong><span>Lifetime points · Top 50 players</span></div>
        ${mine ? `<div class="gw-ranking-your-score"><b>Your position</b><strong>#${mine.rank}</strong><span>${Number(mine.points).toLocaleString()} points</span></div>` : '<div class="gw-ranking-your-score"><b>Your position</b><span>Earn points to appear here</span></div>'}
      </div>
      <div class="gw-ranking-table-wrap"><table class="gw-ranking-table">
        <thead><tr><th>Rank</th><th>Player</th><th>Points</th></tr></thead>
        <tbody>${data.map(row => `<tr class="${row.user_id === myId ? "is-me" : ""}">
          <td>${Number(row.rank) <= 3 ? ["🥇","🥈","🥉"][Number(row.rank)-1] : "#"+row.rank}</td>
          <td>${esc(row.username || "Gamer")}${row.user_id === myId ? ' <small>(You)</small>' : ""}</td>
          <td><strong>${Number(row.points).toLocaleString()}</strong></td>
        </tr>`).join("")}</tbody>
      </table></div>
      <p class="gw-ranking-note">Rankings use verified weekly challenge results and achievement bonuses. Points are lifetime totals and do not reset.</p>
    `;
  } catch (error) {
    area.innerHTML = '<p>Could not load rankings: ' + esc(error.message) + '</p><p>Run <strong>global-ranking-setup.sql</strong> in the Supabase SQL Editor to enable the new scoring rules.</p>';
  }
})();