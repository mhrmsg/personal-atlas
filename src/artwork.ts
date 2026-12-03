// Original, deterministic vector illustrations & cartographic marks. No remote image dependencies.
export function artwork(kind: string, label: string) {
  const opening = `<svg viewBox="0 0 640 480" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">`;
  if (kind === "botanical") {
    let leaves = "";
    for (let i = 0; i < 13; i++) {
      const y = 382 - i * 22;
      const x = 313 + Math.sin(i * 0.38) * 21;
      const length = 108 - Math.abs(i - 5) * 10;
      for (const side of [-1, 1]) {
        const tipX = x + length * side;
        leaves += `<path d="M${x},${y} Q${x + length * side * 0.28},${y - 54} ${tipX},${y - 43} Q${x + length * side * 0.65},${y + 5} ${x},${y}" fill="${side === 1 ? "#65745b" : "#7d886b"}" stroke="#47563e" stroke-width=".6"/><path d="M${x},${y} Q${x + length * side * 0.5},${y - 23} ${tipX},${y - 43}" fill="none" stroke="#ced0ae" stroke-width=".8"/>`;
      }
    }
    return `${opening}<rect width="640" height="480" fill="#e8e6d6"/><path d="M320 426Q302 300 333 181T319 75" fill="none" stroke="#4b5d40" stroke-width="2"/>${leaves}<g fill="#737b62" font-family="Georgia" font-size="10" letter-spacing="3"><text x="42" y="43">HERBARIUM / 002</text><text x="445" y="443">STUDY OF GROWTH</text></g><path d="M41 414h36m-18-18v36" stroke="#9c9f89" fill="none"/><ellipse cx="321" cy="435" rx="60" ry="3" fill="#6a7451" opacity=".1"/></svg>`;
  }
  if (kind === "orbital") {
    let lines = "";
    for (let i = 0; i < 28; i++) {
      lines += `<ellipse cx="320" cy="245" rx="${65 + i * 4.7}" ry="${132 - i * 2.5}" transform="rotate(${i * 4 - 50} 320 245)" fill="none" stroke="${i % 3 === 0 ? "#e0b879" : "#a2aa8e"}" stroke-width=".7" opacity="${0.3 + i / 45}"/>`;
    }
    return `${opening}<rect width="640" height="480" fill="#333e34"/><circle cx="320" cy="245" r="80" fill="#b79b63" opacity=".08"/>${lines}<circle cx="353" cy="122" r="7" fill="#e3bc79"/><g fill="#c8c8a8" font-family="Georgia" font-size="10" letter-spacing="3"><text x="42" y="43">ORBITAL / 003</text><text x="414" y="443">A STUDY IN TIME</text></g><path d="M42 414h36m-18-18v36" stroke="#a0a98c" fill="none" opacity=".5"/></svg>`;
  }
  let contours = "";
  for (let i = 0; i < 29; i++) {
    const points = Array.from({ length: 129 }, (_, j) => {
      const a = (j / 128) * Math.PI * 2;
      const r =
        46 + i * 6.2 + Math.sin(a * 3 + i * 0.12) * 10 + Math.cos(a * 5) * 5;
      return `${320 + Math.cos(a) * r},${238 + Math.sin(a) * r * 0.64 - i * 0.3}`;
    }).join(" ");
    contours += `<polyline points="${points}" fill="none" stroke="${i % 5 === 0 ? "#747a57" : "#9ca17d"}" stroke-width="${i % 5 === 0 ? 1 : 0.65}"/>`;
  }
  return `${opening}<rect width="640" height="480" fill="#e1e3cc"/>${contours}<path d="M80 288Q220 158 290 261T558 198" stroke="#eff0de" stroke-width="17" fill="none"/><path d="M80 288Q220 158 290 261T558 198" stroke="#a7c0b4" stroke-width="8" fill="none"/><g fill="#737b62" font-family="Georgia" font-size="10" letter-spacing="3"><text x="42" y="43">TOPOGRAPHY / 001</text><text x="422" y="443">AN UNNAMED LAND</text></g><circle cx="367" cy="179" r="5" fill="#a3513e"/><circle cx="367" cy="179" r="12" fill="none" stroke="#a3513e" stroke-width=".7"/><path d="M42 414h36m-18-18v36" stroke="#9c9f89" fill="none"/></svg>`;
}

export const mountainMark = `<svg viewBox="0 0 50 40" fill="none" aria-hidden="true"><path d="M3 31 17 8l12 23 9-15 10 15H3Zm8 0 8-14 8 14M3 37h45" stroke="currentColor" stroke-width="1.3"/><circle cx="35" cy="7" r="3" fill="currentColor"/></svg>`;
export const atlasMark = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width=".85" opacity=".52"/><path d="M12 2.2v4.3M12 17.5v4.3M2.2 12h4.3M17.5 12h4.3" stroke="currentColor" stroke-width=".8" opacity=".55"/><path d="M12 6.2 16 12l-4 5.8L8 12Z" stroke="currentColor" stroke-width="1.05"/><circle cx="12" cy="12" r="1.35" fill="currentColor"/></svg>`;
export const arrow = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 19 19 5M5 5h14v14" stroke="currentColor" stroke-width="1.25"/></svg>`;
