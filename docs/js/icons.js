// The palette, the icon library and the packing of an icon into 63 bytes.
//
// To add an icon or logo, add one entry to LIBRARY: a name, a group, the emoji that turn into it when typed (may be empty), and its slices.
// Slices: the key says how far back the slice lies (0 = front, 4 = back; '13' = the same slice at 1 and 3), then five rows from top
// to bottom, five letters each, left to right. Letters are those of PALETTE, a dot is dark.
(function (C) {
  'use strict';
  const PALETTE = [
    { key: '.', name: 'Off', rgb: [0, 0, 0] }, { key: 'w', name: 'White', rgb: [235, 235, 235] }, { key: 'v', name: 'Soft white', rgb: [110, 110, 110] },
    { key: 'r', name: 'Red', rgb: [255, 0, 0] }, { key: 'o', name: 'Orange', rgb: [249, 100, 0] }, { key: 'y', name: 'Yellow', rgb: [224, 165, 0] },
    { key: 'g', name: 'Green', rgb: [30, 180, 10] }, { key: 't', name: 'Teal', rgb: [0, 160, 105] }, { key: 'c', name: 'Cyan', rgb: [0, 140, 155] },
    { key: 'b', name: 'Blue', rgb: [0, 60, 245] }, { key: 'i', name: 'Indigo', rgb: [100, 0, 254] }, { key: 'p', name: 'Purple', rgb: [179, 0, 248] },
    { key: 'k', name: 'Pink', rgb: [246, 0, 176] }, { key: 's', name: 'Rose', rgb: [255, 0, 90] }, { key: 'n', name: 'Brown', rgb: [120, 50, 0] },
    { key: 'd', name: 'Dark green', rgb: [0, 90, 10] }];

  const LIBRARY = [
    { id: 'heart', name: 'Heart', emoji: '❤♥💖💗💕💘💝💓🧡💛💚💙💜🩷', slices: { 1: '.r.r. rrrrr rrrrr .rrr. ..r..', 0: '..... .s.s. .sss. ..s.. .....', 2: '..... .s.s. .sss. ..s.. .....' } },
    { id: 'smiley', name: 'Smiley', emoji: '😀😃😄😁😊🙂😆😂🤣😍🥰😎', slices: { 1: '.y.y. .y.y. ..... y...y .yyy.' } },
    { id: 'star', name: 'Star', emoji: '⭐🌟✨🤩', slices: { 1: '..y.. yyyyy .yyy. .y.y. y...y', 2: '..... .yyy. .yyy. ..... .....' } },
    { id: 'sun', name: 'Sun', emoji: '☀🌞🌅', slices: { 2: 'o.o.o .yyy. oyyyo .yyy. o.o.o', 1: '..... .yyy. .yyy. .yyy. .....' } },
    { id: 'moon', name: 'Moon', emoji: '🌙🌛🌜🌚🌝', slices: { 12: '..yy. .yy.w .yy.. .yyy. ..yyy' } },
    { id: 'snowflake', name: 'Snowflake', emoji: '❄🌨⛄☃', slices: { 2: 'c.w.c .cwc. wwwww .cwc. c.w.c', '04': '..... ..... ..w.. ..... .....', 13: '..... ..c.. .cwc. ..c.. .....' } },
    { id: 'tree', name: 'Tree', emoji: '🎄🌲🌳', slices: { 1: '..y.. ..g.. .ggg. ggggg ..n..', 2: '..... ..g.. .ggg. ggggg ..n..' } },
    { id: 'cake', name: 'Cake', emoji: '🎂🍰🧁', slices: { 1: '..o.. ..w.. wwwww kwkwk kkkkk', 2: '..... ..... wwwww kkkkk kkkkk' } },
    { id: 'balloon', name: 'Balloon', emoji: '🎈', slices: { 2: '.rrr. rrrrr rrrrr .rrr. ..w..', 1: '..... .wr.. .rrr. ..... .....', 3: '..... .rrr. .rrr. ..... .....' } },
    { id: 'bell', name: 'Bell', emoji: '🔔🛎', slices: { 2: '..y.. .yyy. .yyy. yyyyy ..r..', 13: '..... ..y.. .yyy. .yyy. .....', '04': '..... ..... ..... ..y.. .....' } },
    { id: 'flower', name: 'Flower', emoji: '🌸🌷🌹🌼🌻🌺💐', slices: { 1: '.kkk. kkykk .kkk. ..g.. ..gg.' } },
    { id: 'cat', name: 'Cat', emoji: '🐱🐈😺😸😻', slices: { 1: 'o...o ooooo ogogo ookoo .ooo.' } },
    { id: 'ghost', name: 'Ghost', emoji: '👻', slices: { 1: '.www. w.w.w wwwww wwwww w.w.w', 2: '..... .b.b. ..... ..... .....' } },
    { id: 'fish', name: 'Fish', emoji: '🐟🐠🐡', slices: { 1: '..... .oo.o owooo .oo.o .....', 2: '..... ..... .ooo. ..... .....' } },
    { id: 'house', name: 'House', emoji: '🏠🏡', slices: { 1: '..r.. .rrr. rrrrr .w.w. .w.w.', 2: '..r.. .r.r. r...r .wyw. .wyw.', 3: '..r.. .rrr. rrrrr .www. .www.' } },
    { id: 'note', name: 'Music', emoji: '🎵🎶🎼', slices: { 1: '.pppp .p..p .p..p pp.pp pp.pp' } },
    { id: 'bolt', name: 'Lightning', emoji: '⚡🌩', slices: { 1: '...y. ..y.. .yyy. ..y.. .y...' } },
    { id: 'check', name: 'Check', emoji: '✅✔☑👍', slices: { 12: '....g ...gg g.gg. ggg.. .g...' } },
    { id: 'arrow', name: 'Arrow', emoji: '➡👉▶', slices: { 12: '..c.. ...c. ccccc ...c. ..c..' } },
    { id: 'sad', name: 'Sad', emoji: '😢😞😔😭🙁☹', slices: { 1: '.b.b. .b.b. ..... .bbb. b...b' } },
    { id: 'fire', name: 'Fire', emoji: '🔥', slices: { 1: '..r.. .rr.. rrorr royor .yyy.' } },
    { id: 'gem', name: 'Diamond', emoji: '💎', slices: { 1: '..... .ccc. ccccc .ccc. ..c..' } },
    { id: 'melon', name: 'Watermelon', emoji: '🍉', slices: { 1: '..... rrrrr grrrg .ggg. .....' } },
    { id: 'apple', name: 'Apple', emoji: '🍎🍏', slices: { 1: '...g. .rgr. rrrrr rrrrr .rrr.' } },
    { id: 'india', name: 'India', emoji: '', slices: { 12: 'ooooo ooooo wwbww ggggg ggggg' } },
    { id: 'windows', name: 'Windows', group: 'Logos', emoji: '', slices: { 1: 'rr.gg rr.gg ..... bb.yy bb.yy' } },
    { id: 'youtube', name: 'YouTube', group: 'Logos', emoji: '', slices: { 1: 'rrrrr rr.rr rr..r rr.rr rrrrr', 0: '..... ..w.. ..ww. ..w.. .....' } },
    { id: 'android', name: 'Android', group: 'Logos', emoji: '🤖', slices: { 1: 'g...g .ggg. g.g.g ggggg .....', 0: '..... ..... .w.w. ..... .....' } },
    { id: 'pokeball', name: 'Poké Ball', group: 'Logos', emoji: '', slices: { 1: '.rrr. rr.rr ..w.. ww.ww .www.', 2: '.rrr. rr.rr ..... ww.ww .www.' } },
    { id: 'google', name: 'Google', group: 'Logos', emoji: '', slices: { 1: '.rrr. r.... y.bbb g...b .ggg.' } },
    { id: 'slack', name: 'Slack', group: 'Logos', emoji: '', slices: { 1: '.c.g. cc.gg ..... rr.yy .r.y.' } },
    { id: 'bluetooth', name: 'Bluetooth', group: 'Logos', emoji: '', slices: { 1: '..bb. b.b.b .bbb. b.b.b ..bb.' } },
  ];

  const index = (x, y, z) => x * 25 + y * 5 + z;
  // slices -> 125 palette numbers
  function build(slices) {
    const v = new Uint8Array(125);
    for (const key in slices) {
      const rows = slices[key].split(' ');
      if (rows.length !== 5 || rows.some(r => r.length !== 5)) throw new Error('icon slice needs 5 rows of 5: ' + slices[key]);
      for (const y of key) rows.forEach((row, i) => [...row].forEach((ch, x) => {
        const c = PALETTE.findIndex(p => p.key === ch);
        if (c < 0) throw new Error('unknown colour letter ' + ch);
        v[index(x, +y, 4 - i)] = c;
      }));
    }
    return v;
  }
  function pack(v) { const b = new Uint8Array(63); v.forEach((c, n) => { b[n >> 1] |= n & 1 ? c << 4 : c; }); return b; }
  function unpack(b) { const v = new Uint8Array(125); for (let n = 0; n < 125; n++) v[n] = n & 1 ? b[n >> 1] >> 4 : b[n >> 1] & 15; return v; }
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

  for (const icon of LIBRARY) { icon.group = icon.group || 'Icons'; icon.data = pack(build(icon.slices)); }
  const byEmoji = new Map();
  for (const icon of LIBRARY) for (const e of icon.emoji) byEmoji.set(e, icon);

  Object.assign(C, { PALETTE, LIBRARY, icons: { index, build, pack, unpack, hex, byEmoji } });
})(globalThis.LedCube = globalThis.LedCube || {});
