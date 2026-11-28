const pairs = [
  ["white on brand", "#ffffff", "#1d3fb8"],
  ["hero sub on brand", "#e6ebff", "#1d3fb8"],
  ["ink on paper", "#0b1220", "#f6f5f1"],
  ["muted on paper", "#5a6371", "#f6f5f1"],
  ["ink on surface", "#0b1220", "#ffffff"],
  ["muted on surface", "#5a6371", "#ffffff"],
  ["white on brand-deep", "#ffffff", "#12297f"],
  ["header note on brand-deep", "#cdd6f7", "#12297f"],
  ["day date on brand", "#d5ddf9", "#1d3fb8"],
  ["white on brand (day num)", "#ffffff", "#1d3fb8"],
  ["pill text on brand tint", "#12297f", "#e7ebfa"],
  ["gap text on accent tint", "#8a3c0c", "#fde9dc"],
  ["budget on ok tint", "#0f5132", "#e6f2ec"],
  ["premium on accent tint", "#8a3c0c", "#fde9dc"],
  ["error text on danger tint", "#7a271a", "#fee4e2"],
  ["notice text on ok tint", "#0f5132", "#e6f2ec"],
  ["source note on accent tint", "#7a3208", "#fde9dc"],
  ["ink on accent", "#0b1220", "#f26b21"],
];

function lum(hex) {
  const rgb = hex
    .replace("#", "")
    .match(/.{2}/g)
    .map((h) => parseInt(h, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function ratio(a, b) {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

let fails = 0;
for (const [name, fg, bg] of pairs) {
  const r = ratio(fg, bg);
  const ok = r >= 4.5;
  if (!ok) fails += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${r.toFixed(2)}:1  ${name}  (${fg} on ${bg})`,
  );
}
console.log(fails === 0 ? "\nAll pairs pass 4.5:1" : `\n${fails} pair(s) below 4.5:1`);
