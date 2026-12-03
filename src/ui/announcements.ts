/** Shows one transient, noninteractive title at a time. */
const dwell = { floor: 1600, battle: 1050 };
type AnnouncementKind = keyof typeof dwell;

export class Announcements {
  private timer?: number;
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;

  /** Receives the one banner and its two text elements. */
  constructor(root: HTMLElement, title: HTMLElement, detail: HTMLElement) {
    this.root = root;
    this.title = title;
    this.detail = detail;
  }

  /** Replaces an older banner and starts a fresh timer. */
  show(kind: AnnouncementKind, title: string, detail: string): void {
    this.clear();
    this.root.dataset.kind = kind;
    this.title.textContent = title;
    this.detail.textContent = detail;
    this.root.hidden = false;
    this.timer = window.setTimeout(() => this.clear(), dwell[kind]);
  }

  /** Dismisses the banner, optionally only if it belongs to one type. */
  clear(kind?: AnnouncementKind): void {
    if (kind && this.root.dataset.kind !== kind) return;
    window.clearTimeout(this.timer);
    this.root.hidden = true;
    delete this.root.dataset.kind;
  }
}
