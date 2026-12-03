import { seededRandom } from "./terrain";

/** Same urban idea in the no-WebGL view, without loading scene geometry. */
export function cityMapArtwork() {
  const random = seededRandom(141);
  const blocks: string[] = [];
  for (let x = 80; x < 1000; x += 110)
    for (let y = 70; y < 700; y += 100) {
      const h = 16 + random() * 25;
      blocks.push(
        `<path d="M${x},${y}l48,-${h}l34,18v46l-48,${h}l-34,-18Z" fill="#e4dfcd" stroke="#868c7d" stroke-width=".8"/><path d="M${x},${y}l34,18l48,-${h}M${x + 34},${y + 18}v46" fill="none" stroke="#868c7d" stroke-width=".6"/>`,
      );
    }
  return `<svg viewBox="0 0 1100 800" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill="#f3eed7" d="M0 0h1100v800H0z"/><g transform="translate(0 80) skewY(-12)"><path d="M0 150H1100M0 350H1100M0 550H1100M200 0V800M530 0V800M860 0V800" stroke="#b9bba9" stroke-width="28"/><path d="M0 150H1100M0 350H1100M0 550H1100M200 0V800M530 0V800M860 0V800" stroke="#f3eed7" stroke-dasharray="10 16"/>${blocks.join("")}</g></svg>`;
}
