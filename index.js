const {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder,
  ActionRowBuilder, StringSelectMenuBuilder,
} = require('discord.js');

// ── Config ───────────────────────────────────────────────────────────────────
const TOKEN     = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

const TOTAL_TURNS = 10;

// ── Type data ─────────────────────────────────────────────────────────────────
// Each array is [HR, 3B, 2B, 1B, BB, FO, K, PO, RGO, LGO]
const OUTCOMES = ['HR', '3B', '2B', '1B', 'BB', 'FO', 'K', 'PO', 'RGO', 'LGO'];

const PITCHER_TYPES = {
  'Basic Balanced':       [13,  1, 14, 35, 19, 57, 45, 13, 28, 26],
  'Basic Strikeout':      [11,  2, 16, 34, 19, 57, 62,  8, 20, 22],
  'Basic Finesse':        [13,  1, 14, 38, 18, 46, 34, 16, 34, 37],
  'No Homers':            [ 1,  9, 24, 33, 21, 53, 41, 26, 21, 22],
  'Flyball Pitcher':      [20,  4, 18, 13, 13, 89, 21, 21, 26, 26],
  'Three True Outcomes':  [23,  1,  9, 13, 30, 23,121,  8, 11, 12],
  'Trust Your Defense':   [ 5, 11, 23, 27, 15, 59, 19, 15, 39, 38],
  'Extreme Groundballer': [ 8,  4, 29, 32, 16, 25, 11,  8, 59, 59],
  '1B/BB':                [ 7,  1, 12, 40, 38, 50, 28, 22, 25, 28],
  'Extremely Neutral':    [14, 14, 14, 14, 14, 36, 36, 36, 36, 37],
  'Weak Contact':         [ 9,  2, 25, 29, 13, 26, 11,111, 13, 12],
  'Nothing To Hit':       [11,  2, 13, 24, 42, 45, 31,  9, 37, 37],
  'Single Focus':         [ 6,  1,  8, 69, 10, 25, 11, 69, 25, 27],
  'Position*':            [18,  1, 22, 47, 31, 55, 11, 27, 20, 19],
};

const BATTER_TYPES = {
  'Basic Neutral':        [11,  3, 20, 37, 20, 51, 49, 10, 24, 25],
  'Basic Power':          [21,  1, 14, 20, 20, 60, 60,  6, 24, 24],
  'Basic Contact':        [ 8,  3, 16, 52, 20, 45, 31, 10, 32, 33],
  'Max Homers':           [34,  1, 10,  8, 12, 15,  5,  5, 80, 80],
  'Speedy':               [ 6, 16, 21, 20, 14, 62, 34, 58, 10,  9],
  'Extra Base Focus':     [15,  8, 27, 10, 14, 16, 55, 55, 25, 25],
  '1B/BB':                [ 8,  2, 14, 41, 40, 35, 20, 11, 35, 44],
  'Extremely Neutral':    [15, 15, 15, 15, 15, 35, 35, 35, 35, 35],
  'Work The Count':       [12,  4, 14, 16, 56, 45, 40, 23, 20, 20],
  'HR/K':                 [27,  1, 12, 21, 10, 20, 90, 10, 30, 29],
  'Three True Outcomes':  [25,  1,  7,  7, 45, 20,120,  5, 10, 10],
  'Sacrifice Master':     [10,  2, 15, 34, 30, 99, 10, 10, 30, 10],
  'Single Focused':       [ 7,  1, 10, 70, 10, 20, 10, 75, 24, 23],
  'Pitcher*':             [ 8,  2,  8, 16, 21, 20, 85, 20, 35, 35],
};

// Hand bonuses — applied when pitcher and batter share the same handedness
// [HR, 3B, 2B, 1B, BB, FO, K, PO, RGO, LGO]
const HAND_BONUSES = {
  'Anti-Homer':  [-4, -1, -3, -2, -1,  1,  6,  0,  2,  2],
  'Anti-Single': [-2, -1, -3, -7, -1,  2,  8,  2,  1,  1],
  'Balanced':    [-3, -1, -3, -4, -1,  2,  5,  1,  2,  2],
};

const OUTCOME_POINTS = { HR: 5, '3B': 4, '2B': 3, '1B': 2, BB: 1 };
const OUTCOME_EMOJI  = {
  HR: '🏠', '3B': '🔺', '2B': '✌️', '1B': '1️⃣', BB: '🚶',
  FO: '🌀', K: '❌', PO: '🧤', RGO: '➡️', LGO: '⬅️',
};

// ── Build diff ranges ─────────────────────────────────────────────────────────
// Adds pitcher + batter types, applies hand bonus if same handedness, floors at 0
function buildRanges(pitcherType, batterType, handBonus, sameHand) {
  const ranges = [];
  let cumulative = 0;
  for (let i = 0; i < OUTCOMES.length; i++) {
    let total = PITCHER_TYPES[pitcherType][i] + BATTER_TYPES[batterType][i];
    if (sameHand && handBonus) {
      total = Math.max(0, total + HAND_BONUSES[handBonus][i]);
    }
    cumulative += total;
    ranges.push({ label: OUTCOMES[i], max: cumulative - 1 });
  }
  return ranges;
}

// ── Get result from diff using dynamic ranges ─────────────────────────────────
function getResult(diff, ranges) {
  for (const range of ranges) {
    if (diff <= range.max) {
      const label = range.label;
      return { label, emoji: OUTCOME_EMOJI[label], points: OUTCOME_POINTS[label] || 0 };
    }
  }
  const label = ranges[ranges.length - 1].label;
  return { label, emoji: OUTCOME_EMOJI[label], points: OUTCOME_POINTS[label] || 0 };
}

// ── Scoreboard string ─────────────────────────────────────────────────────────
function scoreboard(g) {
  if (g.history.length === 0) return '';
  const rows = g.history.map((h, i) => {
    const r   = getResult(h.diff, g.ranges);
    const pts = r.points > 0 ? ` · **+${r.points} pts**` : '';
    return `Turn ${i + 1}: pitch **${h.pitch}** · swing **${h.swing}** · diff **${h.diff}** · ${r.emoji} ${r.label}${pts}`;
  });
  const avg      = (g.history.reduce((sum, h) => sum + h.diff, 0) / g.history.length).toFixed(1);
  const totalPts = g.history.reduce((sum, h) => sum + getResult(h.diff, g.ranges).points, 0);
  return (
    `\n\n📋 **Scoreboard**\n` +
    rows.join('\n') +
    `\n\nAverage diff: **${avg}** · Total points: **${totalPts}**`
  );
}

// ── Menu builders ─────────────────────────────────────────────────────────────
function pitcherTypeMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('select_pitcher_type')
      .setPlaceholder('Select your pitcher type…')
      .addOptions(Object.keys(PITCHER_TYPES).map(name => ({ label: name, value: name })))
  );
}

function batterTypeMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('select_batter_type')
      .setPlaceholder('Select your batter type…')
      .addOptions(Object.keys(BATTER_TYPES).map(name => ({ label: name, value: name })))
  );
}

function handBonusMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('select_hand_bonus')
      .setPlaceholder('Select your hand bonus…')
      .addOptions(Object.keys(HAND_BONUSES).map(name => ({ label: name, value: name })))
  );
}

function handednessMenu(customId, label) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(customId)
      .setPlaceholder(`Select ${label} handedness…`)
      .addOptions([
        { label: 'Right Handed', value: 'R' },
        { label: 'Left Handed',  value: 'L' },
      ])
  );
}

// ── Check if setup is complete and start if so ────────────────────────────────
function setupComplete(g) {
  return g.pitcherType && g.handBonus && g.pitcherHand && g.batterType && g.batterHand;
}

// ── Game state (one game per server) ─────────────────────────────────────────
const games = new Map();

// ── Register slash commands globally ─────────────────────────────────────────
async function registerCommands() {
  const startgame = new SlashCommandBuilder()
    .setName('startgame')
    .setDescription('Start a 10-turn pitch/swing session and assign roles')
    .addUserOption(opt =>
      opt.setName('pitcher').setDescription('The user who will pitch each turn').setRequired(true)
    )
    .addUserOption(opt =>
      opt.setName('batter').setDescription('The user who will swing each turn').setRequired(true)
    );

  const endgame = new SlashCommandBuilder()
    .setName('endgame')
    .setDescription('End the current game session early');

  const pitch = new SlashCommandBuilder()
    .setName('pitch')
    .setDescription('Throw your number for this turn (Pitcher only)')
    .addIntegerOption(opt =>
      opt.setName('value').setDescription('Your pitch (1–1000)').setRequired(true).setMinValue(1).setMaxValue(1000)
    );

  const swing = new SlashCommandBuilder()
    .setName('swing')
    .setDescription('Swing at the pitch (Batter only)')
    .addIntegerOption(opt =>
      opt.setName('value').setDescription('Your swing (1–1000)').setRequired(true).setMinValue(1).setMaxValue(1000)
    );

  const status = new SlashCommandBuilder()
    .setName('status')
    .setDescription('Show the current game status and scoreboard');

  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(CLIENT_ID), {
    body: [startgame, endgame, pitch, swing, status].map(c => c.toJSON()),
  });
  console.log('✅ Commands registered globally: /startgame /endgame /pitch /swing /status');
}

// ── Bot ───────────────────────────────────────────────────────────────────────
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', () => console.log(`🤖 Logged in as ${client.user.tag}`));

client.on('interactionCreate', async interaction => {
  const guildId = interaction.guildId;
  const userId  = interaction.user.id;

  // ── Select menu interactions ───────────────────────────────────────────────
  if (interaction.isStringSelectMenu()) {
    const setup = games.get(guildId);
    if (!setup || setup.started) return;

    const chosen = interaction.values[0];

    // Pitcher type
    if (interaction.customId === 'select_pitcher_type') {
      if (userId !== setup.pitcherId) {
        await interaction.reply({ content: `⚠️ Only the Pitcher (<@${setup.pitcherId}>) can select this.`, ephemeral: true });
        return;
      }
      setup.pitcherType = chosen;
      await interaction.update({ content: `🟡 Pitcher type set to **${chosen}**. Now select your hand bonus:`, components: [handBonusMenu()] });
      return;
    }

    // Hand bonus
    if (interaction.customId === 'select_hand_bonus') {
      if (userId !== setup.pitcherId) {
        await interaction.reply({ content: `⚠️ Only the Pitcher (<@${setup.pitcherId}>) can select this.`, ephemeral: true });
        return;
      }
      setup.handBonus = chosen;
      await interaction.update({ content: `🟡 Hand bonus set to **${chosen}**. Now select your throwing hand:`, components: [handednessMenu('select_pitcher_hand', 'pitcher')] });
      return;
    }

    // Pitcher handedness
    if (interaction.customId === 'select_pitcher_hand') {
      if (userId !== setup.pitcherId) {
        await interaction.reply({ content: `⚠️ Only the Pitcher (<@${setup.pitcherId}>) can select this.`, ephemeral: true });
        return;
      }
      setup.pitcherHand = chosen;
      const handLabel = chosen === 'R' ? 'Right Handed' : 'Left Handed';
      await interaction.update({ content: `🟡 **Pitcher setup complete!**\nType: **${setup.pitcherType}** · Bonus: **${setup.handBonus}** · Hand: **${handLabel}**`, components: [] });
      if (setupComplete(setup)) await startGame(interaction, guildId);
      return;
    }

    // Batter type
    if (interaction.customId === 'select_batter_type') {
      if (userId !== setup.batterId) {
        await interaction.reply({ content: `⚠️ Only the Batter (<@${setup.batterId}>) can select this.`, ephemeral: true });
        return;
      }
      setup.batterType = chosen;
      await interaction.update({ content: `🔵 Batter type set to **${chosen}**. Now select your batting hand:`, components: [handednessMenu('select_batter_hand', 'batter')] });
      return;
    }

    // Batter handedness
    if (interaction.customId === 'select_batter_hand') {
      if (userId !== setup.batterId) {
        await interaction.reply({ content: `⚠️ Only the Batter (<@${setup.batterId}>) can select this.`, ephemeral: true });
        return;
      }
      setup.batterHand = chosen;
      const handLabel = chosen === 'R' ? 'Right Handed' : 'Left Handed';
      await interaction.update({ content: `🔵 **Batter setup complete!**\nType: **${setup.batterType}** · Hand: **${handLabel}**`, components: [] });
      if (setupComplete(setup)) await startGame(interaction, guildId);
      return;
    }
  }

  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  const game = games.get(guildId);

  // ── /startgame ──────────────────────────────────────────────────────────────
  if (commandName === 'startgame') {
    if (game) {
      await interaction.reply({
        content: `⚠️ A game is already in progress (turn ${game.turn}/${TOTAL_TURNS}). Use \`/endgame\` to cancel it first.`,
        ephemeral: true,
      });
      return;
    }

    const pitcher = interaction.options.getUser('pitcher');
    const batter  = interaction.options.getUser('batter');

    if (pitcher.id === batter.id) {
      await interaction.reply({ content: `⚠️ The Pitcher and Batter must be different users.`, ephemeral: true });
      return;
    }

    games.set(guildId, {
      pitcherId:   pitcher.id,
      batterId:    batter.id,
      pitcherType: null,
      handBonus:   null,
      pitcherHand: null,
      batterType:  null,
      batterHand:  null,
      turn:        1,
      pending:     null,
      history:     [],
      ranges:      null,
      started:     false,
    });

    await interaction.reply({
      content:
        `⚾ **Game setup started!**\n\n` +
        `🟡 **Pitcher:** <@${pitcher.id}>\n` +
        `🔵 **Batter:** <@${batter.id}>\n\n` +
        `Both players must complete their setup below.`,
    });

    await interaction.followUp({
      content: `🟡 <@${pitcher.id}> — select your pitcher type:`,
      components: [pitcherTypeMenu()],
    });

    await interaction.followUp({
      content: `🔵 <@${batter.id}> — select your batter type:`,
      components: [batterTypeMenu()],
    });

    return;
  }

  // ── /endgame ────────────────────────────────────────────────────────────────
  if (commandName === 'endgame') {
    if (!game) {
      await interaction.reply({ content: `⚠️ No game is currently running.`, ephemeral: true });
      return;
    }
    const board = game.started ? scoreboard(game) : '';
    games.delete(guildId);
    await interaction.reply({ content: `🛑 Game ended early by <@${userId}>.` + board });
    return;
  }

  // ── /status ─────────────────────────────────────────────────────────────────
  if (commandName === 'status') {
    if (!game) {
      await interaction.reply({ content: `No game is currently running. Use \`/startgame\` to begin.`, ephemeral: true });
      return;
    }
    if (!game.started) {
      await interaction.reply({ content: `⏳ Game is still in setup — waiting for both players to complete their selections.`, ephemeral: true });
      return;
    }
    const sameHand   = game.pitcherHand === game.batterHand;
    const handNote   = sameHand ? ` · 🤝 Same hand — **${game.handBonus}** bonus active` : ` · ↔️ Different hands — no bonus`;
    const waitingFor = game.pending
      ? `Waiting for **Batter** <@${game.batterId}> to \`/swing\`.`
      : `Waiting for **Pitcher** <@${game.pitcherId}> to \`/pitch\`.`;
    await interaction.reply({
      content:
        `⚾ **Game in progress — Turn ${game.turn}/${TOTAL_TURNS}**\n` +
        `🟡 Pitcher: <@${game.pitcherId}> (${game.pitcherType}, ${game.pitcherHand})\n` +
        `🔵 Batter: <@${game.batterId}> (${game.batterType}, ${game.batterHand})` +
        handNote + `\n` +
        waitingFor +
        scoreboard(game),
      ephemeral: true,
    });
    return;
  }

  // ── /pitch ──────────────────────────────────────────────────────────────────
  if (commandName === 'pitch') {
    if (!game || !game.started) {
      await interaction.reply({ content: `⚠️ No game is running yet. Use \`/startgame\` to begin.`, ephemeral: true });
      return;
    }
    if (userId !== game.pitcherId) {
      await interaction.reply({ content: `⚠️ Only the assigned Pitcher (<@${game.pitcherId}>) can use \`/pitch\`.`, ephemeral: true });
      return;
    }
    if (game.pending) {
      await interaction.reply({ content: `⚠️ You already pitched this turn. Waiting for the Batter to \`/swing\`.`, ephemeral: true });
      return;
    }

    const value = interaction.options.getInteger('value');
    game.pending = { number: value };

    await interaction.reply({ content: `✅ Pitch of **${value}** locked in — only you can see this!`, ephemeral: true });
    await interaction.followUp({
      content:
        `⚾ **Turn ${game.turn}/${TOTAL_TURNS}** — <@${game.pitcherId}> has thrown a pitch!\n` +
        `<@${game.batterId}> — swing with \`/swing\`!`,
    });
    return;
  }

  // ── /swing ──────────────────────────────────────────────────────────────────
  if (commandName === 'swing') {
    if (!game || !game.started) {
      await interaction.reply({ content: `⚠️ No game is running yet. Use \`/startgame\` to begin.`, ephemeral: true });
      return;
    }
    if (userId !== game.batterId) {
      await interaction.reply({ content: `⚠️ Only the assigned Batter (<@${game.batterId}>) can use \`/swing\`.`, ephemeral: true });
      return;
    }
    if (!game.pending) {
      await interaction.reply({ content: `⚠️ No pitch has been thrown yet. Waiting for <@${game.pitcherId}> to \`/pitch\`.`, ephemeral: true });
      return;
    }

    const swingValue = interaction.options.getInteger('value');
    const pitchValue = game.pending.number;
    const rawDiff    = Math.abs(pitchValue - swingValue);
    const wrapDiff   = 1000 - rawDiff;
    const diff       = Math.min(rawDiff, wrapDiff);
    const result     = getResult(diff, game.ranges);

    game.history.push({ pitch: pitchValue, swing: swingValue, diff });
    game.pending = null;

    const currentTurn = game.turn;
    const isLastTurn  = currentTurn === TOTAL_TURNS;
    const pointsLine  = result.points > 0 ? ` · **+${result.points} pts**` : '';

    let msg =
      `⚾ **Turn ${currentTurn}/${TOTAL_TURNS} Result**\n\n` +
      `🟡 Pitch: **${pitchValue}** · 🔵 Swing: **${swingValue}**\n` +
      `Diff: **${diff}** · ${result.emoji} **${result.label}**${pointsLine}`;

    if (isLastTurn) {
      msg += `\n\n🏁 **Game over!** All ${TOTAL_TURNS} turns complete.` + scoreboard(game);
      games.delete(guildId);
    } else {
      game.turn += 1;
      msg += `\n\n<@${game.pitcherId}> — throw turn ${game.turn} with \`/pitch\`!`;
    }

    await interaction.reply({ content: msg });
    return;
  }
});

// ── Start the game once all selections are complete ───────────────────────────
async function startGame(interaction, guildId) {
  const game     = games.get(guildId);
  const sameHand = game.pitcherHand === game.batterHand;
  game.ranges    = buildRanges(game.pitcherType, game.batterType, game.handBonus, sameHand);
  game.started   = true;

  const pitcherHandLabel = game.pitcherHand === 'R' ? 'Right' : 'Left';
  const batterHandLabel  = game.batterHand  === 'R' ? 'Right' : 'Left';
  const handNote = sameHand
    ? `🤝 Same handedness — **${game.handBonus}** bonus applied!`
    : `↔️ Different handedness — no hand bonus applied.`;

  // Build readable range summary
  let cumulative = 0;
  const rangeLines = game.ranges.map(r => {
    const low = cumulative;
    cumulative = r.max + 1;
    return `${OUTCOME_EMOJI[r.label]} **${r.label}**: ${low}–${r.max}`;
  });

  await interaction.followUp({
    content:
      `✅ **Both players ready! Game is starting.**\n\n` +
      `🟡 Pitcher: <@${game.pitcherId}> — **${game.pitcherType}** · Bonus: **${game.handBonus}** · **${pitcherHandLabel} Handed**\n` +
      `🔵 Batter: <@${game.batterId}> — **${game.batterType}** · **${batterHandLabel} Handed**\n` +
      `${handNote}\n\n` +
      `📊 **Outcome ranges for this game:**\n` +
      rangeLines.join('\n') + `\n\n` +
      `<@${game.pitcherId}> — throw the first pitch with \`/pitch\`!`,
  });
}

// ── Start ─────────────────────────────────────────────────────────────────────
(async () => {
  await registerCommands();
  await client.login(TOKEN);
})();
