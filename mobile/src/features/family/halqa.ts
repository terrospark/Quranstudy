export interface HalqaMember {
  id: string;
  name: string;
  /** Today's portion read; null while it is not known. */
  done: boolean | null;
}

export interface HalqaBead extends HalqaMember {
  /** Turns round the ring from the top, clockwise: 0 to 1. */
  angle: number;
}

export interface HalqaView {
  beads: HalqaBead[];
  read: number;
  /** Everyone has read today. */
  closed: boolean;
  /** Names of those known not to have read yet. */
  waiting: string[];
}

/** The family halqa (ADR 0017): everyone on one ring, closed when everyone has read today. */
export function halqa(members: HalqaMember[]): HalqaView {
  const n = members.length;
  return {
    beads: members.map((m, i) => ({ ...m, angle: n > 0 ? i / n : 0 })),
    read: members.filter((m) => m.done === true).length,
    closed: n > 0 && members.every((m) => m.done === true),
    waiting: members.filter((m) => m.done === false).map((m) => m.name),
  };
}
