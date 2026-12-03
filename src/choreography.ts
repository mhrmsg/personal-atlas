/** Arrival performances are independent of camera resets and reading-panel moves. */
export class ChapterDirector {
  private pending = -1;
  private starts = [-100, -100, -100, -100];
  private active = -1;
  constructor(private onAction: (chapter: number, playing: boolean) => void) {}
  visit(chapter: number, motion: boolean) {
    this.cancel();
    this.pending = motion ? chapter : -1;
  }
  cancel() {
    this.pending = -1;
    this.starts.fill(-100);
    if (this.active >= 0) this.onAction(this.active, false);
    this.active = -1;
  }
  pause() {
    this.pending = -1;
  }
  play(chapter: number, time: number) {
    if (chapter < 0 || chapter > 3) return;
    this.pending = -1;
    this.starts[chapter] = time - 0.001;
    this.active = chapter;
    this.onAction(chapter, true);
  }
  update(time: number, progress: number, motion: boolean) {
    if (motion && this.pending >= 0 && progress >= 0.86)
      this.play(this.pending, time);
    const actions = this.starts.map((start) =>
      time - start < 6 ? time - start : 0,
    );
    if (this.active >= 0 && actions[this.active] === 0) {
      this.onAction(this.active, false);
      this.active = -1;
    }
    return actions;
  }
}
