export type DealType = 'strategic' | 'pe' | 'merger' | 'investment' | 'ipo';
/** `talks`: a sale only reported to be under discussion — nothing signed, counted in no figure. */
export type DealStatus = 'announced' | 'closed' | 'talks';
export type Confidence = 'high' | 'medium';
/** How the price is known: stated by the companies, reported by the press, a maximum that includes contingent
 *  amounts, or a figure that leaves a contingent part out (see `valueNote`). */
export type ValueBasis = 'disclosed' | 'reported' | 'up-to' | 'excl-earnout';

export type LayerId = 'identity_access' | 'software_cloud' | 'exposure_defense' | 'data_trust' | 'services';

/** `pending`: a sale has been agreed and announced but not yet reported as closed. */
export type VendorStatus = 'public' | 'private' | 'pe-owned' | 'acquired' | 'pending';

export type PublisherType = 'investor' | 'analyst' | 'government' | 'media' | 'vendor';
export type ReportKind = 'report' | 'article' | 'grant' | 'podcast' | 'newsletter';

export type VoiceKind = 'vc' | 'angel' | 'analyst' | 'operator' | 'media';

/** What an event is for: an industry conference, a start-up or investor summit, a vendor's own gathering, a government
 *  or policy meeting, or a community meetup (for example one listed on Luma). */
export type EventKind = 'conference' | 'investor' | 'vendor' | 'government' | 'community';
export type EventFormat = 'in-person' | 'virtual' | 'hybrid';
export type EventCost = 'free' | 'paid' | 'invite' | 'unknown';
export type EventRegion = 'north-america' | 'europe' | 'middle-east' | 'asia-pacific' | 'latin-america' | 'africa' | 'other' | 'online';

export interface Deal {
  id: string;
  date: string;
  year: number;
  quarter: string;
  acquirer: string;
  target: string;
  valueUsdM: number | null;
  type: DealType;
  segment: string;
  status: DealStatus;
  headline: string;
  sourceName: string;
  sourceUrl: string;
  confidence: Confidence;
  valueBasis: ValueBasis;
  valueNote: string | null;
  /** False when the target's primary business is not cybersecurity: listed, but kept out of every figure. */
  securityTarget: boolean;
  multiple: DealMultiple | null;
  /** A second, independent page that states the same deal. */
  corroboration: { name: string; url: string } | null;
}

export interface DealMultiple {
  /** Price divided by the target's ARR or annual revenue. */
  value: number;
  basis: 'ARR' | 'revenue';
  note: string;
  url: string;
}

export interface Segment {
  id: string;
  name: string;
  layer: LayerId;
  summary: string;
  /** Compact name for charts and narrow spaces, e.g. "Exposure Mgmt". */
  shortName: string;
}

export interface Vendor {
  name: string;
  segment: string;
  hq: string | null;
  status: VendorStatus;
  owner: string | null;
  ownerYear: number | null;
  sourceUrl: string | null;
}

export interface KeyStat {
  label: string;
  value: string;
}

export interface Report {
  id: string;
  title: string;
  publisher: string;
  publisherType: PublisherType;
  kind: ReportKind;
  date: string;
  url: string;
  summary: string;
  /** One line on why an investor should read it. */
  why: string;
  /** Investor themes from REPORT_THEMES the item is filed under. */
  themes: string[];
  tags: string[];
  keyStats: KeyStat[];
  /** Cataloged from a private report library; the document itself is not published here. */
  library: boolean;
  /** For library documents: the kind of Gartner document (e.g. "Magic Quadrant"). */
  docKind: string | null;
  /** For library documents: the analysts named on the cover. */
  analysts: string[];
}

export interface Outlet {
  name: string;
  url: string;
}

export interface RecentItem {
  title: string;
  date: string | null;
  url: string;
}

export interface Voice {
  id: string;
  name: string;
  role: string;
  firm: string;
  kind: VoiceKind;
  focus: string;
  outlets: Outlet[];
  recent: RecentItem[];
  sourceUrl: string | null;
}

export interface Meta {
  generatedAt: string;
  dataAsOf: string;
  windowStart: string;
  /** The one area the events calendar covers, when it is limited to one. */
  eventsArea?: string;
  /** When the events were last read on their pages, when that is later than `dataAsOf`. */
  eventsAsOf?: string;
  counts: {
    deals: number;
    vendors: number;
    segments: number;
    reports: number;
    voices: number;
    library: number;
    events: number;
  };
}

export interface ChangelogEntry {
  date: string;
  title: string;
  summary: string;
  added: { deals: number; reports: number; voices: number; vendors: number; events: number };
  highlights: string[];
}

/** A conference, summit or meetup worth attending. Dates are as the organiser's page states them. */
export interface EventItem {
  id: string;
  name: string;
  organizer: string;
  kind: EventKind;
  format: EventFormat;
  startDate: string;
  /** Null for a one-day event. */
  endDate: string | null;
  city: string | null;
  country: string | null;
  region: EventRegion;
  /** Who it is for, in a few words. */
  audience: string;
  /** One line on why it is worth going to. */
  why: string;
  cost: EventCost;
  /** A registration or application deadline stated on the organiser's page. */
  deadline: string | null;
  deadlineNote: string | null;
  /** The listing platform the event is on, such as "luma". */
  platform: string | null;
  url: string;
  sourceName: string;
}

export interface DataBundle {
  meta: Meta;
  segments: Segment[];
  vendors: Vendor[];
  deals: Deal[];
  reports: Report[];
  voices: Voice[];
  changelog: ChangelogEntry[];
  events: EventItem[];
}
