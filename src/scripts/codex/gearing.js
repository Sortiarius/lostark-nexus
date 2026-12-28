// Gearing chapter. Tabs follow the in-game Character Info window; picking anything shows the
// upgrades you can do to it as branches. Facts: KR 12/23 notes (13623). Icons: art/ic (Smilegate
// item dictionary). Screenshots: art/ui (from the notes). English names are ours.
(() => {
  const IC = (n) => `/images/codex/ic/${n}.png`;
  const AGS = (n) => `https://cdn.ags.lol/icon/${n}.png`;
  const SHOT = (n) => `/images/codex/ui/${n}.webp`;
  const root = document.querySelector('[data-gearing]');
  const detail = document.querySelector('[data-gearing-detail]');
  if (!root) return;

  const GRADES = [['lowest', 'Lowest'], ['low', 'Low'], ['mid', 'Mid'], ['high', 'High'], ['highest', 'Highest']];

  // ─── Upgrades (the branches) ───
  // Each returns the detail for one piece. p = the piece being looked at.
  const UP = {
    refine: (p) => ({
      name: 'Refine', tag: 'Upgrades the piece', icon: IC(p.icon), dup: true,
      value: `+${p.refine} / 5`, meter: [p.refine, 5],
      lead: `Refining takes your ${p.lower} from +0 to +5. Every step raises its item level, which is what opens up new areas and content. It never fails.`,
      facts: [['Steps', '+0 to +5'], ['Can fail', 'Never'], ['Raises', 'Item level'], ['Stays with', `This ${p.lower}`]],
      steps: [`Wear the ${p.lower} you want to refine.`, `Get a second ${p.lower} of the same tier and grade that has never been refined. Refining uses it up.`, 'Open Growth Management (=), choose Refining and refine.'],
      note: `When you put on a better ${p.lower}, it starts again at +0. The ${p.slotUp === 'hone' ? 'honing' : 'Magic Infusion'} on this slot stays.`,
      uses: [p.icon, 'gold'], shot: ['refine1', 'Growth Management › Refining'],
    }),
    hone: (p) => ({
      name: 'Hone', tag: 'Upgrades the slot', icon: IC(p.weapon ? 'destruction' : 'guardian'),
      value: `+${p.honing} / 25`, meter: [p.honing, 25],
      lead: `Honing makes the ${p.lower} slot stronger, from +0 to +25, adding stats such as Attack Amplification. It belongs to the slot, so when you put on a better ${p.lower} it keeps every level.`,
      facts: [['Steps', '+0 to +25'], ['Can fail', 'Yes'], ['Raises', 'Stats'], ['Stays with', 'The slot']],
      steps: [`Collect ${p.weapon ? 'Destruction' : 'Guardian'} Stones of Life and Lumenter fusion material from requests and raids.`, 'Each try has a set chance to succeed. A failure fills Artisan\'s Energy, and at 100% the next try always works.', `Add Great ${p.weapon ? 'Embers' : 'Needles'} to raise the chance when you have spares.`],
      uses: [p.weapon ? 'destruction' : 'guardian', 'fusion', p.weapon ? 'ember' : 'needle', 'gold'], shot: ['honing', 'Growth Management › Honing'],
    }),
    infuse: (p) => ({
      name: 'Infuse', tag: 'Upgrades the slot', icon: IC(p.treasure ? 'core-treasure' : 'core-acc'),
      value: p.phase ? `Phase ${p.phase} / 11` : 'Not started', meter: [p.phase, 11],
      lead: `Magic Infusion gives the ${p.lower} slot three bonus effects, each with a grade. Infuse, look at what came up, and save it if it beats what you have. It belongs to the slot, so it stays when you change ${p.lower}s, and works even with the slot empty.`,
      facts: [['Effects', 'Three'], ['Grades', 'Lowest to Highest'], ['Levels', 'Phase 1 to 11'], ['Stays with', 'The slot']],
      steps: ['Infuse with a Magic Core and gold. Three effects appear.', 'Don\'t like one? Transmute it with a Magic Controller to change its type or its grade, up to three times.', 'Save to keep the result. Every infusion also fills the Phase bar, and each Phase makes the slot\'s effects stronger.'],
      grades: true,
      uses: [p.treasure ? 'core-treasure' : 'core-acc', 'gold'], shot: ['inf1', 'Growth Management › Magic Infusion'],
    }),
    effects: (p) => ({
      name: 'Reroll effects', tag: 'Upgrades the piece', icon: IC(`tune-${p.kind}`),
      value: `${p.refine} of 5 open`, meter: [p.refine, 5],
      lead: `Ancient-grade Fate pieces open an effect slot each time you refine them, up to five. Each slot gets a random effect, and you can reroll any you don't want.`,
      facts: [['Effect slots', 'One per refine'], ['Rare effects', 'Slots 3 and 5'], ['Needs', 'Ancient Fate piece'], ['Stays with', `This ${p.lower}`]],
      steps: ['Refine the piece to open its effect slots.', `Pick a slot and reroll it with ${p.kindName} Tuning Stones and gold. The same effect can come back.`, 'Sometimes a slot Flashes: its effect jumps to the highest value and keeps it through later rerolls.'],
      note: 'Tuning Stones come from breaking down Ancient Fate pieces you don\'t need.',
      uses: [`tune-${p.kind}`, 'gold'], shot: ['refine2', 'Growth Management › Refining'],
    }),
  };

  // Simulators we link to instead of building our own. LOADEX (English, by Shake) follows Korea's Dec 23 rates;
  // 로아지지 (loagg.com, Korean) has the Part 2 slot honing calculator.
  const SIMS = {
    refine: ['https://loadex.pages.dev/refining/', 'Refining Simulator', 'LOADEX', 'English', 'Refine an Ancient piece and reroll its effects at Korea\'s official rates, with the tuning stone and gold it costs.'],
    effects: ['https://loadex.pages.dev/refining/', 'Refining Simulator', 'LOADEX', 'English', 'Reroll effect slots at Korea\'s official rates and see how many tuning stones a target effect takes.'],
    infuse: ['https://loadex.pages.dev/infusion/', 'Magick Infusion Simulator', 'LOADEX', 'English', 'Roll infusions at Korea\'s official rates and estimate the gold to reach the effects you want.'],
    hone: ['https://loagg.com/calc/slot-honing', 'Slot Honing Calculator', '로아지지 · loagg.com', 'Korean', 'Expected materials and gold to hone each slot to your target, counting Artisan\'s Energy.'],
  };
  const RAIDS = [['Horizon Cathedral', 'Horizon Cathedral', 'unknown'], ['Witch of Agony, Serca', 'Witch of Agony, Serca', 'unknown'], ['Belgardin, Arbiter of Death', 'Belgardin, Arbiter of Death', 'unknown']];
  const SHOP = ['Integrated Shop', null, 'shop', IC('gold-bound')];
  const MAT_FROM = {
    stone: [["Adventurer's Requests", "Adventurer's Requests", 'unknown'], ['Guardian Frontier', 'Guardian Frontier', 'unknown'], ...RAIDS, ['Paradise', 'Paradise (Hell)', 'unknown'], ['World Boss', 'World Boss', 'unknown'], ['Adventure Island', 'Adventure Island', 'unknown'], ['Expeditions', 'Expeditions', 'frag'], SHOP, ['Market', null, 'market']],
    fusion: [['Golden Compass', 'Golden Compass', 'random'], ['Paradise', 'Paradise (Hell)', 'unknown'], ['Expeditions', 'Expeditions', 'frag'], SHOP, ['Market', null, 'notrade']],
    helper: [['Paradise', 'Paradise (Hell)', 'unknown'], ['Market', null, 'notrade']],
    core: [["Adventurer's Requests", "Adventurer's Requests", 'unknown'], ['Golden Compass', 'Golden Compass', 'random'], ['Guardian Frontier', 'Guardian Frontier', 'unknown'], ['Paradise', 'Paradise (Hell)', 'unknown'], ['World Boss', 'World Boss', 'unknown'], ['Adventure Island', 'Adventure Island', 'unknown'], ['Expeditions', 'Expeditions', 'frag'], SHOP, ['Market', null, 'market']],
    tune: (p) => [...RAIDS, ["Adventurer's Requests", "Adventurer's Requests", 'unknown'], ['Guardian Frontier', 'Guardian Frontier', 'unknown'], ...(p.kind === 'weapon' || p.kind === 'armor' ? [['Adventure Island', 'Adventure Island', 'unknown']] : []), ['Toypia', 'Toypia', 'random'], [`Break down Ancient ${p.kindName.toLowerCase()} pieces`, null, 'salvage', IC(p.icon)], ['Market', null, 'notrade']],
    gear: [...RAIDS, ['Golden Compass', 'Golden Compass', 'random']],
  };
  const MATS = {
    refine: (p) => [[IC(p.icon), `A second ${p.lower}`, 'Same tier, part and grade, never refined. It is used up.', 'gear']],
    hone: (p) => [[IC(p.weapon ? 'destruction' : 'guardian'), p.weapon ? 'Destruction Stone of Life' : 'Guardian Stone of Life', 'Used on every try.', 'stone'],
      [IC('fusion'), 'Lumenter Fusion Material', 'Used on every try.', 'fusion'],
      [IC(p.weapon ? 'ember' : 'needle'), p.weapon ? 'Great Ember' : 'Great Needle', 'Optional. Raises the chance to succeed.', 'helper']],
    infuse: (p) => [[IC(p.treasure ? 'core-treasure' : 'core-acc'), p.treasure ? 'Treasure Magic Core' : 'Accessory Magic Core', 'Used on every infusion.', 'core']],
    effects: (p) => [[IC(`tune-${p.kind}`), `Ancient ${p.kindName} Tuning Stone`, 'Used on every reroll.', 'tune']],
  };
  const PLURAL = { 'Destruction Stone of Life': 'Destruction Stones of Life', 'Guardian Stone of Life': 'Guardian Stones of Life', 'Great Ember': 'Great Embers', 'Great Needle': 'Great Needles', 'Treasure Magic Core': 'Treasure Magic Cores', 'Accessory Magic Core': 'Accessory Magic Cores' };
  // Icon bar: used on every try on the left, optional on the right; the selected one shows its details.
  const matsHTML = (id, p) => {
    const per = { refine: 'refine', hone: 'try', infuse: 'infusion', effects: 'reroll' }[id];
    const all = [...MATS[id](p).map(([icon, name, sub, from]) => ({ icon, name, sub, from, opt: from === 'helper' })),
      { icon: IC('gold'), name: 'Gold', sub: `Paid on every ${per}.`, from: null, opt: false }];
    const sel = all.find((m) => m.name === state.mat) || all[0];
    const btn = (m) => `<button type="button" class="mb-item ${m.opt ? 'opt' : ''}" data-mat="${m.name}" aria-pressed="${m === sel}" title="${m.name}"><img src="${m.icon}" alt="${m.name}"></button>`;
    const req = all.filter((m) => !m.opt), opt = all.filter((m) => m.opt);
    const rows = sel.from && (typeof MAT_FROM[sel.from] === 'function' ? MAT_FROM[sel.from](p) : MAT_FROM[sel.from]);
    return `<span class="steps-title">What you'll need</span>
      <div class="mat-bar"><div class="mb-group"><small>Every ${per}</small><div>${req.map(btn).join('')}</div></div>
        ${opt.length ? `<span class="mb-sep"></span><div class="mb-group opt"><small>Optional</small><div>${opt.map(btn).join('')}</div></div>` : ''}</div>
      <div class="mat-info ${sel.opt ? 'opt' : ''}"><div class="mi-head"><img src="${sel.icon}" alt=""><div><b>${sel.name}</b><small>${sel.sub}</small></div></div>
        ${rows ? sourcesHTML(sel.from === 'gear' ? 'Where to get gear' : `Where to get ${PLURAL[sel.name] ?? sel.name}`, rows) : ''}</div>`;
  };
  const simHTML = (id) => { const s = SIMS[id]; if (!s) return '';
    return `<a class="eqx-sim" href="${s[0]}" target="_blank" rel="noopener" title="${s[4]}"><small>Try it · ${s[3]}</small><b>${s[1]} ↗</b></a>`; };

  // ─── Equipment: the 16 pieces, laid out like the Character Info window ───
  const P = (id, name, icon, kind, extra) => ({ id, name, lower: name.toLowerCase(), icon, kind, ...extra });
  const KIND = { weapon: 'Weapon', armor: 'Armor', acc: 'Accessory', treasure: 'Treasure' };
  const PIECES = [
    P('helm', 'Helm', 'helm', 'armor', { col: 'l', refine: 3, honing: 21 }),
    P('shoulder', 'Shoulders', 'shoulder', 'armor', { col: 'l', refine: 3, honing: 21 }),
    P('chest', 'Chest', 'chest', 'armor', { col: 'l', refine: 2, honing: 17 }),
    P('pants', 'Pants', 'pants', 'armor', { col: 'l', refine: 1, honing: 15 }),
    P('gloves', 'Gloves', 'gloves', 'armor', { col: 'l', refine: 0, honing: 15 }),
    P('belt', 'Belt', 'belt', 'armor', { col: 'l', refine: 2, honing: 17 }),
    P('weapon', 'Weapon', 'weapon', 'weapon', { col: 'bl', refine: 4, honing: 23, weapon: true }),
    P('gauntlet', 'Gauntlet', 'gauntlet', 'weapon', { col: 'bl', refine: 3, honing: 21, weapon: true }),
    P('necklace', 'Necklace', 'necklace', 'acc', { col: 'r', refine: 3, phase: 2 }),
    P('earring1', 'Earring', 'earring', 'acc', { col: 'r', refine: 1, phase: 1 }),
    P('earring2', 'Earring', 'earring', 'acc', { col: 'r', refine: 0, phase: 1 }),
    P('ring1', 'Ring', 'ring', 'acc', { col: 'r', refine: 3, phase: 2 }),
    P('ring2', 'Ring', 'ring', 'acc', { col: 'r', refine: 0, phase: 1 }),
    P('bracelet', 'Bracelet', 'bracelet', 'acc', { col: 'r', refine: 3, phase: 0 }),
    P('relic', 'Relic', 'relic', 'treasure', { col: 'br', refine: 1, phase: 2, treasure: true }),
    P('seal', 'Seal', 'seal', 'treasure', { col: 'br', refine: 0, phase: 3, treasure: true }),
  ];
  for (const p of PIECES) {
    p.slotUp = p.kind === 'weapon' || p.kind === 'armor' ? 'hone' : 'infuse';
    p.kindName = KIND[p.kind];
    p.ups = ['refine', 'effects', p.slotUp];
    p.ilvl = 1795 + p.refine * 5;
  }

  // ─── Engravings, gems, Ark Grid: the same idea, with their own upgrades ───
  // The DPS engravings the 12/23 notes list as valid (유효 각인, 딜러). [name, icon, books read]
  const ENG_POOL = [['Awakening', 'buff_113', 2], ['Master Brawler', 'ability_224', 1], ['Ambush Master', 'buff_148', 3], ["Master's Tenacity", 'buff_147', 0],
    ['Raid Captain', 'buff_210', 1], ['MP Efficiency Increase', 'buff_166', 2], ['Barricade', 'buff_170', 0], ['Broken Bone', 'buff_94', 0],
    ['All-Out Attack', 'ability_236', 1], ['Super Charge', 'achieve_06_14', 2], ['Sight Focus', 'ability_234', 0], ['Adrenaline', 'ability_235', 4],
    ['Stabilized Status', 'buff_105', 1], ['Disrespect', 'achieve_04_30', 0], ['Ether Predator', 'buff_74', 0], ['Keen Blunt Weapon', 'achieve_03_40', 3],
    ['Grudge', 'buff_71', 4], ['Cursed Doll', 'buff_237', 3], ['Precise Dagger', 'ability_239', 2], ['Mass Increase', 'ability_231', 2],
    ['Propulsion', 'ability_232', 0], ['Hit Master', 'ability_233', 1]]
    .map(([name, ic, books]) => ({ name, icon: AGS(ic), read: books * 5, get books() { return Math.floor(this.read / 5); } }));
  const ENG_SLOT_LV = [7, 5, 3, 1, 0];
  const equipped = ['Grudge', 'Adrenaline', 'Cursed Doll', 'Mass Increase', null];
  const engByName = (n) => ENG_POOL.find((x) => x.name === n);
  const ENGS = () => ENG_SLOT_LV.map((slot, k) => {
    const g = equipped[k] && engByName(equipped[k]);
    return { id: 'eng' + k, k, n: k + 1, slot, empty: !g, name: g ? g.name : 'Empty slot', icon: g?.icon, books: g?.books ?? 0 };
  });
  // Put an engraving in a slot. If it is already in another slot, the two swap.
  function equipEng(name, k) {
    const from = equipped.indexOf(name);
    if (from === k) return;
    if (from >= 0) equipped[from] = equipped[k];
    equipped[k] = name;
  }
  const ENG_UP = {
    book: (e) => ({ name: 'Engraving level', tag: 'Upgrades the engraving', icon: AGS('use_9_24'), value: `Lv. ${e.books} / 4`, meter: [e.books, 4],
      lead: `${e.name} gets stronger with each Relic engraving book you read, up to four. The four diamonds under an engraving show how many you've read.`,
      facts: [['Levels', '0 to 4'], ['Costs', 'Relic engraving books'], ['Stays with', 'Your character'], ['Swap freely', 'Yes']],
      steps: ['Ask your class guide which five engravings to use.', 'Read books from the market or from raids. Cheaper engravings are worth finishing first.', 'Equip engravings by dragging them onto the slots in Character Info › Engravings.'], uses: [], shot: ['engrave', 'Growth Management › Engravings'] }),
    slot: (e) => ({ name: 'Slot level', tag: 'Upgrades the slot', icon: IC('recipe'), value: `Lv. ${e.slot} / 7`, meter: [e.slot, 7],
      lead: `Engraving slot ${e.n} upgrades from Lv. 0 to Lv. 7. The higher the slot, the bigger the bonus for whatever engraving sits in it. Upgrades never fail.`,
      facts: [['Levels', '0 to 7'], ['Can fail', 'Never'], ['Costs', 'Engraving Manuals + silver'], ['Stays with', 'The slot']],
      steps: ['Open Growth Management (=) and choose Engravings.', 'Pick a slot and upgrade it with Engraving Manuals and silver.', 'Put your most important engraving in your highest slot.'],
      note: 'Slots open as your item level rises: the second at 500, the third at 900, the fourth at 1340 and the fifth at 1520.',
      uses: ['recipe'], shot: ['engrave', 'Growth Management › Engravings'] }),
  };

  // Skills and tripods copied from the Combat Readiness Gunlancer guide (113 Resounding Thunder), the one guide
  // with exactly eight skills. Each: [name, icon, skill level, key, type, tiers: [[options [name, icon]], picked index or -1]].
  const GL_SKILLS = [["Shield Bash","gl_skill_01_22",14,"Q","Normal",[[[["Open Weakness","tripod_tier_1_100"],["Ready Defense","tripod_tier_1_25"],["Nimble Movement","tripod_tier_1_6"]],0],[[["Shield Enhancement","tripod_tier_2_37"],["Shock Shield","tripod_tier_2_80"],["Weak Point Detection","tripod_tier_2_33"]],2],[[["Additional Hit","tripod_tier_3_50"],["Shield Hack","tripod_tier_3_5"]],1]]],["Guardian's Thundercrack","gl_skill_01_16",14,"W","Normal",[[[["Magick Control","tripod_tier_1_34"],["Quick Prep","tripod_tier_1_56"],["Weak Point Detection","tripod_tier_1_33"]],2],[[["Tenacity","tripod_tier_2_23"],["Tough Strike","tripod_tier_2_0"],["Wide Hit","tripod_tier_2_7"]],2],[[["Lightning Stalk","tripod_tier_3_54"],["Electrocution","tripod_tier_3_51"]],0]]],["Leap Attack","gl_skill_01_5",14,"E","Normal",[[[["Enhanced Strike","tripod_tier_1_0"],["Quick Prep","tripod_tier_1_56"],["Excellent Mobility","tripod_tier_1_10"]],0],[[["Great Earthquake","tripod_tier_2_15"],["Electric Field","tripod_tier_2_17"],["Shockwave","tripod_tier_2_77"]],1],[[["Low Shock","tripod_tier_3_85"],["Leap","tripod_tier_3_40"]],0]]],["Shield Charge","gl_skill_01_3",14,"R","Normal",[[[["Sturdy Armor","tripod_tier_1_25"],["Quick Prep","tripod_tier_1_56"],["Enhanced Strike","tripod_tier_1_0"]],2],[[["Wide Hit","tripod_tier_2_7"],["Shield","tripod_tier_2_75"],["Quick Pace","tripod_tier_2_11"]],0],[[["Unending Attack","tripod_tier_3_38"],["Destruction Charger","tripod_tier_3_2"]],1]]],["Shield Shock","gl_skill_01_18",14,"A","Normal",[[[["Quick Prep","tripod_tier_1_56"],["Nimble Movement","tripod_tier_1_6"],["Shock Shield","tripod_tier_1_80"]],0],[[["Wide Hit","tripod_tier_2_7"],["Earthquake","tripod_tier_2_46"],["Ready Defense","tripod_tier_2_25"]],2],[[["Quaking Shield","tripod_tier_3_187"],["Assault","tripod_tier_3_0"]],1]]],["Shout of Hatred","gl_skill_01_14",10,"S","Normal",[[[["Magick Control","tripod_tier_1_34"],["Wide Hit","tripod_tier_1_7"],["Ready Defense","tripod_tier_1_25"]],0],[[["Lingering Taunt","tripod_tier_2_51"],["Law of the Jungle","tripod_tier_2_61"],["Shield","tripod_tier_2_75"]],2],[[["Open Weakness","tripod_tier_3_100"],["Shout","tripod_tier_3_46"]],0]]],["Nelasia's Energy","gl_skill_01_15",10,"D","Normal",[[[["Quick Pace","tripod_tier_1_11"],["Magick Control","tripod_tier_1_34"],["Quick Prep","tripod_tier_1_56"]],2],[[["Effectiveness","tripod_tier_2_24"],["Shout of Purification","tripod_tier_2_39"],["Lingering Power","tripod_tier_2_51"]],2],[[["Leadership","tripod_tier_3_6"],["Survive","tripod_tier_3_65"]],0]]],["Dash Upper Fire","gl_skill_01_8",7,"F","Gunlance",[[[["Quick Prep","tripod_tier_1_56"],["Excellent Mobility","tripod_tier_1_10"],["Nimble Movement","tripod_tier_1_6"]],0],[[["Enhanced Strike","tripod_tier_2_0"],["Weak Point Detection","tripod_tier_2_33"],["Wide Hit","tripod_tier_2_7"]],2],[[["Spear Hit Enhancement","tripod_tier_3_39"],["Extra Shell","tripod_tier_3_8"]],-1]]]];
  // Every gem a new player gets: the bound Lv. 8 Radiant Gem from the Ark Booster (item 65044180, icon use_13_53).
  const GEM_IC = AGS('use_13_53');
  const GEMS = Array.from({ length: 11 }, (_, i) => ({ id: 'g' + i, lv: 8 }));
  const sockets = { 'sk1:dmg': 'g0', 'sk1:haste': 'g1', 'sk2:dmg': 'g2', 'sk2:haste': 'g3', 'sk0:dmg': 'g4', 'sk0:haste': 'g5' };
  const gemAt = (id) => Object.keys(sockets).find((k) => sockets[k] === id) ?? null;
  const lvIn = (key) => (sockets[key] ? GEMS.find((g) => g.id === sockets[key]).lv : 0);
  const SKILLS = GL_SKILLS.map(([name, ic, lv, key, type, tiers], k) => ({ id: 'sk' + k, name, icon: AGS(ic), lv, key, type, tiers,
    get dmg() { return lvIn(this.id + ':dmg'); }, get haste() { return lvIn(this.id + ':haste'); } }));
  const GEM_UP = {
    dmg: (s) => ({ name: 'Damage gem', tag: 'Gem slot', icon: IC('gem10'), value: s.dmg ? `Lv. ${s.dmg}` : 'Empty', meter: [s.dmg, 12],
      lead: `A gem in ${s.name}'s Damage slot makes the skill hit harder (support skills get a stronger effect instead). Every gem also adds base attack.`,
      facts: [['Gem levels', '1 to 12'], ['Adds', 'Skill damage'], ['Plus', 'Base attack'], ['Swap freely', 'Yes']],
      steps: ['Put Damage gems on the skills that do most of your damage. Your class guide lists them.', 'Fuse three gems of the same level into one of the next level. Three Lv. 10 gems make a Lv. 11.'],
      uses: ['gem10'], shot: ['gem4', 'Skills (K) › Gems'] }),
    haste: (s) => ({ name: 'Haste gem', tag: 'Gem slot', icon: IC('gem10'), value: s.haste ? `Lv. ${s.haste}` : 'Empty', meter: [s.haste, 12],
      lead: `A gem in ${s.name}'s Haste slot shortens its cooldown and speeds up casting, so you use it more often. Every gem also adds base attack.`,
      facts: [['Gem levels', '1 to 12'], ['Adds', 'Cooldown + cast speed'], ['Plus', 'Base attack'], ['Swap freely', 'Yes']],
      steps: ['Put Haste gems on the skills you want to use as often as possible.', 'Gems are shared: tradable gems placed in your roster gem slots work on every character.'],
      note: 'Roster gems level up where they sit, and every character gets the new level.',
      uses: ['gem10'], shot: ['gem1', 'Growth Management › Roster Gems'] }),
  };

  const CORES = [['Order_Sun', 'Order Sun'], ['Order_Moon', 'Order Moon'], ['Order_Star', 'Order Star'], ['Chaos_Sun', 'Chaos Sun'], ['Chaos_Moon', 'Chaos Moon'], ['Chaos_Star', 'Chaos Star']]
    .map(([id, name], k) => ({ id: 'c' + k, name: name + ' core', icon: `/images/cores/LOA_Core_${id}.webp`, order: id.startsWith('Order') }));
  const GRID_UP = {
    core: (c) => ({ name: 'Core', tag: 'Changes skills', icon: c.icon, value: 'Ancient', meter: [3, 4],
      lead: `The ${c.name} changes how some of your skills work. Each class has its own set of cores, and your class guide lists the ones to use.`,
      facts: [['Cores', '3 Order + 3 Chaos'], ['From', 'Endgame raids']], steps: ['Slot the cores your class guide recommends.'], uses: [], shot: null }),
    astro: (c) => ({ name: 'Astrogems', tag: 'Powers the core', icon: AGS(c.order ? 'use_13_138' : 'use_13_140'), value: '4 slotted', meter: [4, 4],
      lead: `Astrogems sit around the ${c.name} and power it up. ${c.order ? 'Order' : 'Chaos'} cores take ${c.order ? 'Order' : 'Chaos'} astrogems.`,
      facts: [['Per core', 'Up to 4'], ['Limit', 'Core willpower']], steps: ['Fill every socket, even with low astrogems.', 'Upgrade the astrogems on your most important core first.'], uses: [], shot: null }),
  };

  // ─── Tabs, in the Character Info window's order ───
  // Touch screens: the touch layer at the bottom starts a drag after a short hold.
  const DRAG = matchMedia('(hover: none)').matches ? 'Press and hold, then drag' : 'Drag';
  const TABS = [
    { id: 'equip', label: 'Equipment', icon: IC('chest'), hint: 'Pick a piece of gear, then one of its upgrades.' },
    { id: 'eng', label: 'Engravings', icon: IC('recipe'), hint: `${DRAG} an engraving from the list onto a slot, drag between slots to swap, or drag one back to the list to remove it. Pick a slot to see how it grows.` },
    { id: 'grid', label: 'Ark Grid', icon: '/images/cores/LOA_Core_Order_Sun.webp', hint: '' },
    { id: 'gem', label: 'Gems', icon: IC('gem10'), hint: `${DRAG} a gem from Roster Gems onto a skill's Damage or Haste socket. Drag between sockets to swap, or back to Roster Gems to take it off. Pick a skill to see its tripods.` },
  ];
  const state = { tab: 'equip', equip: 'helm', eng: 'eng0', engView: null, epView: 'eng', grid: 'c0', gem: 'sk0', up: null };

  const pieceOf = () => ({
    equip: () => { const p = PIECES.find((x) => x.id === state.equip); return { title: p.name, sub: `${p.kindName} · item level ${p.ilvl}`, icon: IC(p.icon), ups: p.ups.map((u) => [u, UP[u](p)]), tagline: 'Three ways to make it stronger' }; },
    eng: () => { const e = ENGS().find((x) => x.id === state.eng); return { title: e.name, sub: `Engraving slot ${e.n}`, icon: e.icon, round: true, ups: (e.empty ? ['slot'] : ['book', 'slot']).map((u) => [u, ENG_UP[u](e)]), tagline: e.empty ? 'Drag an engraving onto this slot' : 'Two ways to make it stronger' }; },
    grid: () => { const c = CORES.find((x) => x.id === state.grid); return { title: c.name, sub: c.order ? 'Order' : 'Chaos', icon: c.icon, round: true, ups: ['core', 'astro'].map((u) => [u, GRID_UP[u](c)]), tagline: 'What makes it stronger' }; },
    gem: () => { const s = SKILLS.find((x) => x.id === state.gem); return { title: s.name, sub: 'Skill', icon: s.icon, ups: ['dmg', 'haste'].map((u) => [u, GEM_UP[u](s)]), tagline: 'Two gem slots' }; },
  })[state.tab]();

  // Engraving wheel, as in Growth Management › Engravings: engravings round the rim with their book
  // level as four diamonds, slot levels in bubbles near the hub, a line from each bubble to its engraving.
  const WHEEL_ANGLES = [-90, -30, 40, 140, -150];
  function engWheel() {
    const at = (deg, r) => { const a = (deg * Math.PI) / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
    const parts = ENGS().map((e, k) => {
      const on = e.id === state.eng;
      const [ex, ey] = at(WHEEL_ANGLES[k], 38);
      const [bx, by] = at(WHEEL_ANGLES[k], 15);
      return {
        line: `<line x1="${bx}" y1="${by}" x2="${ex}" y2="${ey}" class="${on ? 'lit' : ''}"/>`,
        bubble: `<button type="button" class="w-lv ${on ? 'on' : ''} ${e.slot ? '' : 'zero'}" style="--x:${bx}%;--y:${by}%" data-pick="${e.id}" data-then="slot" data-drop-slot="${k}" aria-label="Slot ${e.n} level ${e.slot}"><small>Lv.</small>${e.slot}</button>`,
        node: e.empty
          ? `<button type="button" class="w-node empty ${on ? 'on' : ''}" style="--x:${ex}%;--y:${ey}%" data-pick="${e.id}" data-then="slot" data-drop-slot="${k}"><b>Empty</b><i class="w-empty"></i><span class="w-books"></span></button>`
          : `<button type="button" class="w-node ${on ? 'on' : ''}" style="--x:${ex}%;--y:${ey}%" data-pick="${e.id}" data-then="book" data-drop-slot="${k}" data-drag-slot="${k}" draggable="true"><b>${e.name}</b><img src="${e.icon}" alt="" draggable="false"><span class="w-books" data-books-of="${e.name}" aria-label="Level ${e.books} of 4">${[1, 2, 3, 4].map((n) => `<i class="${n <= e.books ? 'on' : ''}"></i>`).join('')}</span></button>`,
      };
    });
    return `<div class="wheel">
      <span class="w-rim"></span><span class="w-hub"></span>
      <svg class="w-lines" viewBox="0 0 100 100" aria-hidden="true">${parts.map((p) => p.line).join('')}</svg>
      ${parts.map((p) => p.bubble).join('')}${parts.map((p) => p.node).join('')}
    </div>`;
  }

  function engList() {
    const books = (n, name) => `<span class="w-books" data-books-of="${name}">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    return `<div class="eng-list" data-drop-list>
      <div class="el-head"><b>DPS engravings</b><small>${ENG_POOL.length}</small></div>
      <div class="el-grid">${ENG_POOL.map((g) => { const at = equipped.indexOf(g.name); return `<button type="button" class="el-tile ${at >= 0 ? 'in' : ''} ${g.name === state.engView ? 'sel' : ''}" draggable="true" data-drag-eng="${g.name}" title="${g.name}">${at >= 0 ? `<i class="el-in">${at + 1}</i>` : ''}<b>${g.name}</b><img src="${g.icon}" alt="" draggable="false">${books(g.books, g.name)}</button>`; }).join('')}</div>
    </div>`;
  }

  // ─── Engravings side panel: the engraving (roster), then its slot (character) ───
  const RELIC_BOOK = AGS('use_9_25');
  const MANUAL = IC('recipe');
  // Per-level effects we have a source for. Grudge: 18% at Lv. 0, +0.75% per level (Namu Wiki, loasplit.co.kr).
  const ENG_FX = {
    Grudge: (lv) => `Damage to Boss-grade and higher monsters <b>+${(18 + lv * 0.75).toFixed(2)}%</b>. Damage taken <b class="bad">+20%</b>.`,
  };
  // Where things come from. Item sources: Smilegate's item dictionary. Drop type: Smilegate's probability pages
  // (Golden Compass, Adventurer's Requests). Raids, World Boss and Paradise have no published drop type yet.
  // [label, Content Guide entry or null, drop type]
  const BOOK_FROM = [['Horizon Cathedral', 'Horizon Cathedral', 'unknown'], ['Witch of Agony, Serca', 'Witch of Agony, Serca', 'unknown'], ['Belgardin, Arbiter of Death', 'Belgardin, Arbiter of Death', 'unknown'],
    ['World Boss', 'World Boss', 'unknown'], ['Golden Compass', 'Golden Compass', 'random'], ['Market', null, 'market']];
  const MANUAL_FROM = [["Adventurer's Requests", "Adventurer's Requests", 'random'], ['Golden Compass', 'Golden Compass', 'random'], ['Paradise', 'Paradise (Hell)', 'unknown'], ['Market', null, 'nomarket']];
  const DROP = { random: ['Random drop', 'random'], unknown: ['Drop type not confirmed', 'unknown'], market: ['Buy from other players', 'market'], nomarket: ["Can't be bought: bound to the character", 'nomarket'], notrade: ["Can't be traded", 'nomarket'], shop: ['Trade for it with tokens', 'unknown'], salvage: ['Break down gear you don\'t need', 'unknown'], frag: ['Fragments, drop type not confirmed', 'unknown'] };
  const MARKET_ICON = IC('gold');
  const sourcesHTML = (label, rows, open) => `${open ? `<div class="ep-src static"><b class="ep-src-h">${label}</b>` : `<details class="ep-src"><summary>${label}<i></i></summary>`}<ul>${rows.map(([name, entry, drop, own]) => {
    const icon = own || (entry ? window.contentEntryIcon?.(entry) : MARKET_ICON);
    const [tag, cls] = DROP[drop];
    const inner = `<img src="${icon}" alt=""><span><b>${name}</b><small class="dt ${cls}">${tag}</small></span>`;
    return `<li>${entry ? `<button type="button" data-guide="${entry}">${inner}<em>Guide →</em></button>` : `<div class="ep-row ${cls}">${inner}</div>`}</li>`;
  }).join('')}</ul>${open ? '</div>' : '</details>'}`;
  // Slot upgrade costs, only the steps shown in Smilegate's own screenshots (12/23 patch notes and the Engraving game guide):
  // 0 → 1: 140 manuals, 100,000 silver · 2 → 3: 180, 200,000 · 4 → 5: 300, 1,000,000. Other steps aren't published.
  const SLOT_MAX = 7;
  const SLOT_KNOWN = { 1: [140, 100000], 3: [180, 200000], 5: [300, 1000000] };
  const SLOT_COST = Array.from({ length: SLOT_MAX }, (_, i) => ({ step: i + 1, manuals: SLOT_KNOWN[i + 1]?.[0] ?? null, silver: SLOT_KNOWN[i + 1]?.[1] ?? null }));
  const slotCostHTML = (lv) => `<details class="ep-src ep-cost"><summary>Upgrade cost per level<i></i></summary>
    <ul class="ep-costs">${SLOT_COST.map((c) => `<li class="${c.step <= lv ? 'done' : c.step === lv + 1 ? 'next' : ''}"><b>Lv. ${c.step}</b><span><img src="${MANUAL}" alt="Engraving Manuals">${c.manuals ? c.manuals.toLocaleString() : '—'}</span><span><i class="ep-coin sm" aria-label="Silver"></i>${c.silver ? c.silver.toLocaleString() : '—'}</span></li>`).join('')}</ul>
    <p>Figures from Smilegate's in-game screenshots. Costs for the other levels haven't been published yet.</p></details>`;
  const diamonds = (n) => [1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('');

  function engEffect(g) {
    return ENG_FX[g.name] ? ENG_FX[g.name](g.books) : `<span class="ep-todo">Effect numbers for ${g.name} aren't in our data yet.</span>`;
  }

  // One view at a time: the engraving (roster) or its slot (character). A button at the bottom swaps.
  function engPanel() {
    const sel = ENGS().find((x) => x.id === state.eng);
    const name = state.engView ?? (sel.empty ? null : sel.name);
    const g = name && engByName(name);
    const at = g ? equipped.indexOf(g.name) : -1;
    const slot = ENGS()[at >= 0 ? at : sel.k];
    const free = ENGS().find((x) => x.empty) ?? sel;
    const view = g ? state.epView : 'slot';
    const tabs = `<div class="ep-tabs" role="tablist"><button type="button" role="tab" data-epview="eng" aria-selected="${view === 'eng'}" ${g ? '' : 'disabled'}>Engraving</button><button type="button" role="tab" data-epview="slot" aria-selected="${view === 'slot'}">Slot</button></div>`;

    if (view === 'eng') return tabs + `<section class="ep-sec">
        <div class="ep-head"><img src="${g.icon}" alt=""><div><small>Engraving · Relic</small><h4>${g.name}</h4><span class="w-books" data-books-of="${g.name}">${diamonds(g.books)}</span></div><b class="ep-lv" data-live="lv">Lv. ${g.books}</b></div>
        <div class="ep-scope roster"><b>Roster progress</b>Progression made on this system is shared between all your characters.</div>
        <p class="ep-note">Each of your engravings can be upgraded up until level four. This affects all characters on your roster, but only for the engraving that you upgrade.</p>
        <p class="ep-fx" data-live="fx">${engEffect(g)}</p>
        <label class="ep-slider"><span>Relic books read <b data-live="read">${g.read} / 20</b></span>
          <input type="range" min="1" max="20" step="1" value="${Math.max(1, g.read)}" data-books="${g.name}" style="--p:${(Math.max(1, g.read) - 1) / 19 * 100}%">
          <span class="ep-ticks"><i>Lv. 1 · 5</i><i>Lv. 2 · 10</i><i>Lv. 3 · 15</i><i>Lv. 4 · 20</i></span></label>
        <div class="ep-item"><img src="${RELIC_BOOK}" alt=""><div><b>Relic ${g.name} Engraving Recipe</b><small class="ep-how">How to improve</small><small>5 books = +1 level, up to Lv. 4 at 20 books.</small></div></div>
        ${sourcesHTML('Where to get Relic engraving books', BOOK_FROM)}
      </section>`;

    const body = g && at < 0
      ? `<div class="ep-head slot"><span class="ep-num">–</span><div><small>Engraving slot</small><h4>Not equipped</h4></div></div>
          <p class="ep-note">${g.name} isn't in a slot. Drag it onto the wheel, or put it in ${free.empty ? 'empty ' : ''}slot ${free.n} (Lv. ${free.slot}).</p>
          <button type="button" class="ep-btn" data-equip="${g.name}" data-slot="${free.k}">Put in slot ${free.n}</button>`
      : `<div class="ep-head slot"><span class="ep-num">${slot.n}</span><div><small>Engraving slot</small><h4>Slot ${slot.n}</h4><span class="ep-pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < slot.slot ? 'on' : ''}"></i>`).join('')}</span></div><b class="ep-lv">Lv. ${slot.slot}<small> / 7</small></b></div>
        ${slot.empty ? `<div class="ep-empty"><i class="f-empty"></i><p>Slot ${slot.n} is empty. Drag an engraving from the list onto it.</p></div>` : ''}
        <div class="ep-scope char"><b>This character only</b>Progression made on this system only affects this character.</div>
        <p class="ep-note">Each of your slots can be upgraded up until level ${SLOT_MAX}. This bonus affects whatever engraving sits in the slot, so you can change them at any time. You cannot fail a slot upgrade, but the cost rises with each level.</p>
        ${slotCostHTML(slot.slot)}
        <div class="ep-item"><img src="${MANUAL}" alt=""><div><b>Engraving Manual</b><small>Bound to the character, can't be traded. Used with silver for every slot upgrade.</small></div></div>
        <div class="ep-item silver"><span class="ep-coin"></span><div><b>Silver</b><small>Paid with the manuals on every upgrade.</small></div></div>
        ${sourcesHTML('Where to get Engraving Manuals', MANUAL_FROM)}
        <p class="ep-foot">Upgrade in Growth Management (=) › Engravings. Slots open at item level 500, 900, 1340 and 1520.</p>`;
    return tabs + `<section class="ep-sec">${body}</section>`;
  }

  // Slider: update the panel and every set of diamonds for this engraving without re-rendering.
  root.addEventListener('input', (e) => {
    const r = e.target.closest('[data-books]');
    if (!r) return;
    const g = engByName(r.dataset.books);
    g.read = +r.value;
    r.style.setProperty('--p', `${(g.read - 1) / 19 * 100}%`);
    const panel = r.closest('.eng-panel');
    panel.querySelector('[data-live="read"]').textContent = `${g.read} / 20`;
    panel.querySelector('[data-live="lv"]').textContent = `Lv. ${g.books}`;
    panel.querySelector('[data-live="fx"]').innerHTML = engEffect(g);
    root.querySelectorAll(`[data-books-of="${CSS.escape(g.name)}"]`).forEach((d) => { d.innerHTML = diamonds(g.books); });
  });

  // ─── Rendering ───
  const pips = ([n, max]) => `<span class="up-meter"><i style="width:${Math.round((n / max) * 100)}%"></i></span>`;

  // Honing and Magic Infusion stay on the slot when you swap gear; refining and its effects belong to the item (12/23 notes).
  function splitHTML() {
    const p = PIECES.find((x) => x.id === state.equip);
    const card = (id, y, k) => { const u = UP[id](p), bind = id === p.slotUp ? 'slot' : 'item';
      return `<button type="button" class="f-up es-up ${bind} ${id === state.up ? 'on' : ''}" style="--y:${y}%;--i:${k}" data-up="${id}">
        <span class="f-ic">${u.dup ? '<i class="dup">×2</i>' : ''}<img src="${u.icon}" alt=""></span>
        <span class="f-txt"><b>${u.name}</b><em>${u.value}</em>${pips(u.meter)}</span></button>`; };
    const line = (y0, y1, id, k) => `<path d="M 25 ${y0} C 42 ${y0}, 40 ${y1}, 56 ${y1}" class="${id === p.slotUp ? 'slot' : 'item'} ${id === state.up ? 'lit' : ''}" style="--i:${k}"/>`;
    const slotVal = p.slotUp === 'hone' ? `Honing +${p.honing}` : p.phase ? `Infusion phase ${p.phase}` : 'Infusion not started';
    return `<div class="focus es">
      <svg class="f-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${line(25, 17, 'refine', 0)}${line(25, 43, 'effects', 1)}${line(73, 82, p.slotUp, 2)}</svg>
      <div class="es-slot"><span class="es-frame"><img src="${IC(p.icon)}" alt=""></span><b>${p.name} slot</b><small>${slotVal}</small></div>
      <div class="es-item"><span class="f-frame"><img src="${IC(p.icon)}" alt=""></span><b>${p.name}</b><small>+${p.refine} · item level ${p.ilvl}</small></div>
      <span class="es-gap" aria-hidden="true">swap gear</span>
      <span class="es-tag item" style="--y:1%">Replaced when you swap gear</span>
      ${card('refine', 17, 0)}${card('effects', 43, 1)}
      <span class="es-tag slot" style="--y:63%">Stays on the slot</span>
      ${card(p.slotUp, 82, 2)}
    </div>`;
  }
  function focusHTML(f) {
    const n = f.ups.length;
    const ys = n === 3 ? [24, 55, 86] : n === 2 ? [36, 74] : [55];
    const lines = ys.map((y, k) => `<path d="M 30 50 C 46 50, 44 ${y}, 60 ${y}" class="${f.ups[k][0] === state.up ? 'lit' : ''}" style="--i:${k}"/>`).join('');
    return `<div class="focus">
      <svg class="f-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      <div class="f-piece ${f.round ? 'round' : ''}"><span class="f-frame">${f.icon ? `<img src="${f.icon}" alt="">` : '<i class="f-empty"></i>'}</span><b>${f.title}</b><small>${f.sub}</small></div>
      <small class="f-tagline">${f.tagline}</small>
      ${f.ups.map(([id, u], k) => `<button type="button" class="f-up ${id === state.up ? 'on' : ''}" style="--y:${ys[k]}%;--i:${k}" data-up="${id}">
        <span class="f-ic">${u.dup ? '<i class="dup">×2</i>' : ''}<img src="${u.icon}" alt=""></span>
        <span class="f-txt"><small>${u.tag}</small><b>${u.name}</b><em>${u.value}</em>${pips(u.meter)}</span></button>`).join('')}
    </div>`;
  }

  // Skills (K) window: skill list with two gem sockets each, tripods in the middle, roster gems on the right
  const TIER_LV = [4, 7, 10];
  // Where gems drop: the tradable Lv. 1 Radiant Gem's sources in Smilegate's item dictionary (65043010).
  // Golden Compass gives gems as 1 of 6 roster rewards (16.67%, probability page); the others aren't published.
  const GEM_FROM = [['Golden Compass', 'Golden Compass', 'random'], ['Guardian Frontier', 'Guardian Frontier', 'unknown'], ['World Boss', 'World Boss', 'unknown'], ['Adventure Island', 'Adventure Island', 'unknown'], ['Market', null, 'market']];
  const SOCKET_TIP = {
    dmg: ['Damage socket', 'Makes the skill hit harder.', [['Damage', '+36%'], ['Stagger', '+10%'], ['Support effect', '+8%', 'support skills only'], ['Base attack', '+0.8%']]],
    haste: ['Haste socket', 'Lets you use the skill more often.', [['Cooldown', '−20%'], ['Cast speed', '+10%'], ['Base attack', '+0.8%']]],
  };
  const sockTip = (kind) => { const [t, lead, rows] = SOCKET_TIP[kind];
    return `<span class="gk-tip ${kind}" tabindex="0"><i></i>${kind === 'dmg' ? 'Damage' : 'Haste'}<span class="tip" role="tooltip"><b>${t}</b><small>${lead}</small><span class="tip-lv">Lv. 8 gem</span>${rows.map(([a, v, n]) => `<span class="tip-row">${a}${n ? `<em>${n[0].toUpperCase() + n.slice(1)}</em>` : ''}<b>${v}</b></span>`).join('')}</span></span>`; };
  const GEM_SPOTS = [[15, 21], [33, 21], [67, 21], [85, 21], [32, 50], [50, 50], [68, 50], [15, 79], [33, 79], [67, 79], [85, 79]];
  function gemSock(s, kind) {
    const key = `${s.id}:${kind}`, g = sockets[key];
    return `<span class="gs ${kind} ${g ? 'full' : ''}" data-drop-sock="${key}" ${g ? `draggable="true" data-drag-sock="${key}"` : ''} title="${kind === 'dmg' ? 'Damage' : 'Haste'} socket">${g ? `<img src="${GEM_IC}" alt="" draggable="false"><small>Lv.${lvIn(key)}</small>` : ''}</span>`;
  }
  const gemIcon = (lv) => AGS('use_13_' + (45 + lv));
  const gemChip = (n, lv) => `<span class="gem-chip">${n}× <img src="${gemIcon(lv)}" alt=""><b>Lv. ${lv} Radiant Gem</b></span>`;
  const gemIntro = () => `<div class="gem-intro">
    <div class="gi-text">
      <p>Gems are an extremely long term progression system that buff the damage, cooldown reduction, stagger, and cast speed of your skills. You equip gems into slots on your skills, which either increase the skill's damage (if in a damage slot) or reduce its cooldown (if in a haste slot).</p>
      <p>In order to get higher level gems, you fuse three lower level gems together. For example, ${gemChip(3, 8)} turns into ${gemChip(1, 9)}. Gems go up to Level 12 in total, with higher level gems giving stronger bonuses.</p>
      <p>When you complete Ark Booster, you'll be given a set of level 8 and 7 gems, which cannot be fused into higher level gems. You'll have to farm them from relevant content or buy them from the market over time.</p>
    </div>
    <div class="ep-scope roster"><b>Roster progress</b>Progression made on this system is shared between all your characters. The exception is character-bound gems, which are rare.</div>
  </div>`;
  function gemBoard() {
    const sel = SKILLS.find((s) => s.id === state.gem);
    const used = GEMS.filter((g) => gemAt(g.id)).length;
    const rows = SKILLS.map((s) => `<div class="gk-row ${s.id === state.gem ? 'on' : ''}" data-pick="${s.id}" role="button" tabindex="0">
      <span class="gk-ic"><img src="${s.icon}" alt="" draggable="false"><i>${s.key}</i></span>
      <span class="gk-name"><small class="${s.type.toLowerCase()}">${s.type}</small><b>${s.name}</b></span>
      <span class="gk-lv"><b>${s.lv}</b><small>Skill Lv.</small></span>
      <span class="gk-tri">${s.tiers.map(([opts, p]) => (p >= 0 ? `<img src="${AGS(opts[p][1])}" alt="" title="${opts[p][0]}" draggable="false">` : '<i></i>')).join('')}</span>
      <span class="gk-socks">${gemSock(s, 'dmg')}${gemSock(s, 'haste')}</span></div>`).join('');
    const tri = `<div class="gt-head"><img src="${sel.icon}" alt=""><div><small>Tripods</small><b>${sel.name}</b></div></div>
      ${sel.tiers.map(([opts, p], i) => `<div class="gt-tier ${p < 0 ? 'locked' : ''}"><span class="gt-num">${['I', 'II', 'III'][i]}</span>
        <div class="gt-opts">${opts.map(([n, ic], k) => `<span class="gt-opt ${k === p ? 'on' : ''}"><img src="${AGS(ic)}" alt=""><small>${n}</small></span>`).join('')}</div>
        ${p < 0 ? `<em>Unlocks at skill level ${TIER_LV[i]}</em>` : ''}</div>`).join('')}`;
    const gems = GEMS.map((g, i) => {
      const at = gemAt(g.id), on = at && SKILLS.find((s) => s.id === at.split(':')[0]);
      return `<span class="gr-gem ${at ? 'used ' + at.split(':')[1] : ''}" style="--x:${GEM_SPOTS[i][0]}%;--y:${GEM_SPOTS[i][1]}%" draggable="true" data-drag-gem="${g.id}" title="${on ? `In ${on.name}'s ${at.endsWith('dmg') ? 'Damage' : 'Haste'} socket` : 'Not equipped'}">
        <img src="${GEM_IC}" alt="" draggable="false"><small>Lv.${g.lv}</small>${on ? `<i class="gr-badge"><img src="${on.icon}" alt="" draggable="false"></i>` : ''}</span>`;
    }).join('');
    return `<div class="gem-board">
      <div class="gk-list"><div class="gk-head"><span>Skills</span><span class="gk-sh">${sockTip('dmg')}${sockTip('haste')}</span></div>${rows}</div>
      <div class="gk-tripods">${tri}</div>
      <aside class="gk-roster" data-drop-roster>
        <div class="gr-tabs" role="tablist"><button type="button" role="tab" aria-selected="true">Roster Gems</button><button type="button" role="tab" aria-selected="false" disabled>Character Gems</button></div>
        <p class="gr-status">${used === GEMS.length ? 'All equipped' : `${used} of ${GEMS.length} equipped`}<small>${DRAG} onto a skill's socket</small></p>
        <div class="gr-sigil">${gems}</div>
        ${sourcesHTML('Where to get gems', GEM_FROM)}
      </aside></div>`;
  }

  const EQ_INTRO = `<div class="eqx-intro">
      <p>There are two types of equipment: Gear and Accessories. Each drops from different raids, allowing you to farm for gear pieces, which you can equip directly or use for upgrades.</p>
      <p>Each piece of equipment has one progression system that sticks to the slot (Honing/Infusion), and two that are tied to the specific piece of gear itself, which you are meant to upgrade and replace over time.</p>
      <div class="ep-scope char"><b>This character only</b>All Equipment can only be used by the character it was dropped on.</div>
    </div>`;
  const ENG_INTRO = `<div class="eqx-intro eng-intro"><p>Engravings are another long term progression system. When equipped, they offer very strong damage boosts. Different classes use different engravings, and there's a lot of build variety you can create by switching up your engraving selection.</p></div>`;
  function boardHTML() {
    if (state.tab === 'equip') {
      const slot = (p) => `<button type="button" class="eq ${p.id === state.equip ? 'on' : ''}" data-pick="${p.id}" title="${p.name}"><img src="${IC(p.icon)}" alt=""><em>+${p.refine}</em></button>`;
      const col = (c) => PIECES.filter((p) => p.col === c).map(slot).join('');
      return `<div class="eqx"><div class="eqx-left"><div class="eq-board compact">
        <div class="eq-col l">${col('l')}</div>
        <div class="eq-mid">${splitHTML()}</div>
        <div class="eq-col r">${col('r')}</div>
        <div class="eq-row bl">${col('bl')}</div>
        <div class="eq-row br">${col('br')}</div>
      </div>${EQ_INTRO}</div><aside class="eqx-panel">${eqPanel()}</aside></div>`;
    }
    if (state.tab === 'grid') return `<div class="gm-stage gm-out"><img src="/images/cores/LOA_Core_Order_Sun.webp" alt=""><p>Ark Grid is a long term progression system that empowers your character. Due to its complexity, it has its own guide.</p><div class="ep-scope char"><b>This character only</b>Progression made on this system only affects this character.</div><a class="btn" href="/ark-grid/">View Guide →</a></div>`;
    if (state.tab === 'gem') return gemBoard();
    if (state.tab === 'eng') return `<div class="eng-wrap"><div class="eng-board">${engList()}<div class="eng-wheel">${engWheel()}</div><aside class="eng-panel">${engPanel()}</aside></div>${ENG_INTRO}</div>`;
    const list = {
      grid: () => `<div class="core-list">${CORES.map((c) => `<button type="button" class="row ${c.id === state.grid ? 'on' : ''} ${c.order ? 'order' : 'chaos'}" data-pick="${c.id}"><img src="${c.icon}" alt=""><b>${c.name}</b></button>`).join('')}</div>`,
      gem: () => `<div class="sk-list"><div class="sk-head"><span>Skill</span><span>Damage</span><span>Haste</span></div>${SKILLS.map((s) => `<button type="button" class="sk-row ${s.id === state.gem ? 'on' : ''}" data-pick="${s.id}"><img src="${s.icon}" alt=""><b>${s.name}</b>${[s.dmg, s.haste].map((lv, k) => `<span class="gsock ${k ? 'haste' : 'dmg'} ${lv ? '' : 'empty'}">${lv ? `<img src="${IC('gem10')}" alt=""><small>Lv.${lv}</small>` : ''}</span>`).join('')}</button>`).join('')}</div>`,
    }[state.tab]();
    return `<div class="split-board">${list}<div class="split-focus">${focusHTML(pieceOf())}</div></div>`;
  }

  function detailBody(f, u, k, inPanel, sim = '') {
    return `<div>
      <div class="d-head"><span class="d-icon"><img src="${u.icon}" alt=""></span><div><small>${f.title} · upgrade ${k + 1} of ${f.ups.length}</small><h4>${u.name}</h4></div></div>
      <span class="up-tag ${u.tag.includes('slot') ? 'slot' : ''}">${u.tag}</span>
      <p>${u.lead}</p>
      ${sim}
      <div class="facts">${u.facts.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('')}</div>
      ${u.steps?.length ? `<span class="steps-title">How to do it</span><ol class="steps">${u.steps.map((t, i) => `<li style="--i:${i}">${t}</li>`).join('')}</ol>` : ''}
      ${u.grades ? `<div class="grade-key"><small>Effect grades</small>${GRADES.map(([c, l]) => `<span class="g-${c}">${l}</span>`).join('')}</div>` : ''}
      ${u.note ? `<div class="callout note"><small>Good to know</small>${u.note}</div>` : ''}
      ${u.uses?.length ? `<div class="rewards"><small>You'll need</small><div>${u.uses.map((r, i) => `<img style="--i:${i}" src="${IC(r)}" alt="">`).join('')}</div></div>` : ''}
      ${u.shot ? `<a class="shot" href="${SHOT(u.shot[0])}" target="_blank" rel="noopener"><small>In game · ${u.shot[1]}</small><img src="${SHOT(u.shot[0])}" alt="In-game screenshot"></a>` : ''}
      ${inPanel ? '' : '<div class="d-actions"><a href="#">Read the full guide →</a></div>'}</div>`;
  }
  function renderDetail() {
    const f = pieceOf();
    const [, u] = f.ups.find(([id]) => id === state.up) ?? f.ups[0];
    detail.innerHTML = detailBody(f, u, f.ups.findIndex(([id]) => id === state.up));
  }
  function eqPanel() {
    const f = pieceOf();
    const k = Math.max(0, f.ups.findIndex(([id]) => id === state.up));
    const [id, u] = f.ups[k];
    const p = PIECES.find((x) => x.id === state.equip);
    return `<div class="ep-tabs eqx-tabs" role="tablist">${f.ups.map(([uid, x]) => `<button type="button" role="tab" data-up="${uid}" aria-selected="${uid === id}"><img src="${x.icon}" alt="">${x.name}</button>`).join('')}</div>
      <div class="eqx-body">
        <div class="d-head"><span class="d-icon"><img src="${u.icon}" alt=""></span><div><small>${f.title} · upgrade ${k + 1} of ${f.ups.length}</small><h4>${u.name}</h4></div>${simHTML(id)}</div>
        <p>${u.lead}</p>
        <div class="eqx-facts">${u.facts.filter(([x]) => x !== 'Stays with').map(([x, y]) => x === 'Can fail' ? (y === 'Never' ? '<span class="ok">Cannot Fail</span>' : '<span class="bad">Can Fail</span>') : `<span>${x} <b>${y}</b></span>`).join('')}</div>
        ${u.steps?.length ? `<span class="steps-title">How to do it</span><ol class="steps">${u.steps.map((t, i) => `<li style="--i:${i}">${t}</li>`).join('')}</ol>` : ''}
        ${u.grades ? `<div class="grade-key"><small>Effect grades</small>${GRADES.map(([c, l]) => `<span class="g-${c}">${l}</span>`).join('')}</div>` : ''}
        ${matsHTML(id, p)}
        ${u.shot ? `<a class="shot" href="${SHOT(u.shot[0])}" target="_blank" rel="noopener"><small>In game · ${u.shot[1]}</small><img src="${SHOT(u.shot[0])}" alt="In-game screenshot"></a>` : ''}
      </div>`;
  }

  const ptabs = root.querySelector('[data-gtabs]');
  const glide = root.querySelector('[data-gtabs-glide]');
  const view = root.querySelector('[data-gview]');

  function moveGlide() {
    const b = ptabs.querySelector('[aria-selected="true"]');
    if (!b || !b.offsetWidth) return;
    glide.style.width = b.offsetWidth + 'px';
    glide.style.transform = `translateX(${b.offsetLeft}px)`;
  }
  window.gearingGlide = moveGlide;

  function render(mode) {
    const f = pieceOf();
    if (!f.ups.some(([id]) => id === state.up)) state.up = f.ups[0][0];
    root.closest('.cg')?.classList.toggle('no-detail', true);
    ptabs.querySelectorAll('[data-gtab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.gtab === state.tab)));
    moveGlide();
    view.innerHTML = `<div class="${mode === 'tab' ? 'ptab-view' : mode === 'pick' ? 'calm' : 'calm still'}">${TABS.find((t) => t.id === state.tab).hint ? `<p class="ptab-hint">${TABS.find((t) => t.id === state.tab).hint}</p>` : ''}${boardHTML()}${state.tab === 'gem' ? gemIntro() : ''}</div>`;
    renderDetail();
  }

  ptabs.insertAdjacentHTML('beforeend', TABS.map((t) => `<button type="button" role="tab" data-gtab="${t.id}"><span class="dot"><img src="${t.icon}" alt=""></span>${t.label}</button>`).join(''));
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-gtab]');
    if (t) { if (t.dataset.gtab !== state.tab) { state.tab = t.dataset.gtab; state.up = null; render('tab'); } return; }
    const tile = e.target.closest('[data-drag-eng]');
    if (tile) { const at = equipped.indexOf(tile.dataset.dragEng); state.engView = tile.dataset.dragEng; state.epView = 'eng'; if (at >= 0) state.eng = 'eng' + at; render('up'); return; }
    const sw = e.target.closest('[data-epview]');
    if (sw) { state.epView = sw.dataset.epview; render('up'); return; }
    const guide = e.target.closest('[data-guide]');
    if (guide) { window.openContentEntry?.(guide.dataset.guide); return; }
    const eq = e.target.closest('[data-equip]');
    if (eq) { equipEng(eq.dataset.equip, +eq.dataset.slot); state.eng = 'eng' + eq.dataset.slot; state.engView = eq.dataset.equip; render('pick'); return; }
    const mat = e.target.closest('[data-mat]');
    if (mat) { state.mat = mat.dataset.mat; render('up'); return; }
    if (e.target.closest('.ep-src, .ep-slider')) return;
    const pick = e.target.closest('[data-pick]');
    if (pick) { state.mat = null; const same = state[state.tab] === pick.dataset.pick; state[state.tab] = pick.dataset.pick; if (state.tab === 'eng') { state.engView = null; state.epView = pick.dataset.then === 'slot' ? 'slot' : 'eng'; } if (pick.dataset.then) state.up = pick.dataset.then; render(same ? 'up' : 'pick'); return; }
    const up = e.target.closest('[data-up]');
    if (up) { state.up = up.dataset.up; state.mat = null; render('up'); }
  });
  // Drag and drop on the Gems tab
  let gdrag = null;
  const gBoard = () => root.querySelector('.gem-board');
  const gTarget = (e) => {
    if (!gdrag) return null;
    const s = e.target.closest('[data-drop-sock]');
    if (s) return s;
    const ros = e.target.closest('[data-drop-roster]');
    return ros && gdrag.sock ? ros : null;
  };
  root.addEventListener('dragstart', (e) => {
    const t = e.target.closest('[data-drag-gem], [data-drag-sock]');
    if (!t) return;
    gdrag = t.dataset.dragGem ? { gem: t.dataset.dragGem } : { sock: t.dataset.dragSock };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', gdrag.gem ?? sockets[gdrag.sock]);
    const img = t.querySelector('img');
    if (img) e.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
    requestAnimationFrame(() => { t.classList.add('dragging'); gBoard()?.classList.add('is-dragging', gdrag.gem ? 'from-roster' : 'from-sock'); });
  });
  root.addEventListener('dragend', () => { gdrag = null; root.querySelectorAll('.gem-board .over, .gem-board .dragging').forEach((x) => x.classList.remove('over', 'dragging')); gBoard()?.classList.remove('is-dragging', 'from-roster', 'from-sock'); });
  root.addEventListener('dragover', (e) => {
    const t = gTarget(e);
    if (!t) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!t.classList.contains('over')) { root.querySelectorAll('.gem-board .over').forEach((x) => x.classList.remove('over')); t.classList.add('over'); }
  });
  root.addEventListener('dragleave', (e) => { const t = gTarget(e); if (t && !t.contains(e.relatedTarget)) t.classList.remove('over'); });
  root.addEventListener('drop', (e) => {
    const t = gTarget(e);
    if (!t) return;
    e.preventDefault();
    const to = t.dataset.dropSock;
    if (to) {
      const from = gdrag.sock ?? gemAt(gdrag.gem), gem = gdrag.gem ?? sockets[gdrag.sock], prev = sockets[to];
      if (from !== to) {
        if (from) { if (prev) sockets[from] = prev; else delete sockets[from]; }
        sockets[to] = gem;
      }
      state.gem = to.split(':')[0];
    } else delete sockets[gdrag.sock];
    gdrag = null;
    render('up');
  });
  // Drag and drop on the Engravings tab
  let drag = null;
  const clearOver = () => root.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
  root.addEventListener('dragstart', (e) => {
    const t = e.target.closest('[data-drag-eng], [data-drag-slot]');
    if (!t) return;
    drag = t.dataset.dragEng ? { eng: t.dataset.dragEng } : { slot: +t.dataset.dragSlot };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', drag.eng ?? equipped[drag.slot]);
    const img = t.querySelector('img');
    if (img) e.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
    requestAnimationFrame(() => { t.classList.add('dragging'); root.querySelector('.eng-board')?.classList.add('is-dragging', drag.eng ? 'from-list' : 'from-slot'); });
  });
  root.addEventListener('dragend', () => { drag = null; clearOver(); root.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); root.querySelector('.eng-board')?.classList.remove('is-dragging', 'from-list', 'from-slot'); });
  const dropTarget = (e) => {
    if (!drag) return null;
    const slot = e.target.closest('[data-drop-slot]');
    if (slot) return slot;
    const list = e.target.closest('[data-drop-list]');
    return list && drag.slot !== undefined ? list : null;
  };
  root.addEventListener('dragover', (e) => {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!t.classList.contains('over')) { clearOver(); t.classList.add('over'); }
  });
  root.addEventListener('dragleave', (e) => { const t = dropTarget(e); if (t && !t.contains(e.relatedTarget)) t.classList.remove('over'); });
  root.addEventListener('drop', (e) => {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    if (t.dataset.dropSlot !== undefined) {
      const k = +t.dataset.dropSlot;
      if (drag.eng) equipEng(drag.eng, k);
      else if (drag.slot !== k) [equipped[drag.slot], equipped[k]] = [equipped[k], equipped[drag.slot]];
      state.eng = 'eng' + k;
      state.engView = null;
      state.epView = equipped[k] ? 'eng' : 'slot';
      state.up = equipped[k] ? 'book' : 'slot';
    } else {
      equipped[drag.slot] = null;
      state.eng = 'eng' + drag.slot;
      state.engView = null;
      state.epView = 'slot';
    }
    drag = null;
    render('pick');
  });

  // Touch: phones don't send drag events, so hold an engraving or gem for a moment and drag it with
  // your finger. This sends the same drag events a mouse does, so the handlers above do the rest.
  {
    const HOLD = 220, SLOP = 8, EDGE = 70;
    let src = null, ghost = null, over = null, dt = null, timer = 0, raf = 0, x0 = 0, y0 = 0, x = 0, y = 0;
    const fire = (el, type, rel) => el?.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y, relatedTarget: rel ?? null }));
    const hover = () => {
      const el = document.elementFromPoint(x, y);
      if (el !== over) { fire(over, 'dragleave', el); over = el; fire(over, 'dragenter'); }
      fire(over, 'dragover');
    };
    const place = () => { ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -70%) scale(1.15)`; };
    // Near the top or bottom of the screen, scroll so far-apart targets can be reached.
    let last = 0;
    const edge = (now) => {
      const dt = Math.min(64, now - (last || now)); last = now;
      const top = Math.max(0, document.querySelector('.menu')?.getBoundingClientRect().bottom ?? 0) + EDGE;
      const depth = y < top ? -(top - y) : y > innerHeight - EDGE ? y - innerHeight + EDGE : 0; // px into the edge band
      if (depth) { scrollBy(0, Math.sign(depth) * Math.min(1, Math.abs(depth) / EDGE) * 900 * dt / 1000); hover(); } // up to 900px/s
      raf = requestAnimationFrame(edge);
    };
    const start = () => {
      timer = 0;
      dt = new DataTransfer();
      fire(src, 'dragstart');
      const img = src.querySelector('img') ?? src, r = img.getBoundingClientRect();
      ghost = img.cloneNode(true);
      ghost.className = 'touch-ghost';
      Object.assign(ghost.style, { width: r.width + 'px', height: r.height + 'px' });
      document.body.append(ghost);
      place();
      navigator.vibrate?.(12);
      hover();
      last = 0;
      raf = requestAnimationFrame(edge);
    };
    const stop = () => {
      clearTimeout(timer); cancelAnimationFrame(raf);
      ghost?.remove();
      src = ghost = over = dt = null; timer = raf = 0;
    };
    root.addEventListener('touchstart', (e) => {
      const el = e.target.closest('[draggable="true"]');
      if (!el || e.touches.length > 1) return;
      src = el; x = x0 = e.touches[0].clientX; y = y0 = e.touches[0].clientY;
      timer = setTimeout(start, HOLD);
    }, { passive: true });
    addEventListener('touchmove', (e) => {
      if (!src) return;
      x = e.touches[0].clientX; y = e.touches[0].clientY;
      if (!ghost) { if (Math.hypot(x - x0, y - y0) > SLOP) stop(); return; } // a scroll, not a drag
      e.preventDefault();
      place();
      hover();
    }, { passive: false });
    addEventListener('touchend', (e) => {
      if (!src) return;
      if (ghost) {
        e.preventDefault(); // no click after a drag
        fire(document.elementFromPoint(x, y), 'drop');
        fire(src.isConnected ? src : root, 'dragend');
      }
      stop();
    }, { passive: false });
    addEventListener('touchcancel', () => { if (ghost) fire(src.isConnected ? src : root, 'dragend'); stop(); });
    // Holding also opens the browser's own long-press menu and native drag on some phones: keep only ours.
    root.addEventListener('contextmenu', (e) => { if (src) e.preventDefault(); });
    root.addEventListener('dragstart', (e) => { if (src && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  render('tab');
})();
