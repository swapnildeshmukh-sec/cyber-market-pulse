import type {
  DealType,
  EventCost,
  EventFormat,
  EventKind,
  EventRegion,
  LayerId,
  PublisherType,
  ReportKind,
  VendorStatus,
  VoiceKind,
} from '../types';

export interface Meta {
  label: string;
  color: string;
}

export const TYPE_META: Record<DealType, { label: string; short: string; color: string }> = {
  strategic: { label: 'Strategic acquisition', short: 'Strategic', color: '#0F6E56' },
  pe: { label: 'Private equity buyout', short: 'PE', color: '#C2410C' },
  merger: { label: 'Merger', short: 'Merger', color: '#7C3AED' },
  investment: { label: 'Venture / growth investment', short: 'Investment', color: '#1D4ED8' },
  ipo: { label: 'IPO', short: 'IPO', color: '#0E7490' },
};
export const DEAL_TYPES: DealType[] = ['strategic', 'pe', 'merger', 'investment', 'ipo'];

export const STATUS_META: Record<VendorStatus, Meta> = {
  public: { label: 'Public', color: '#0F6E56' },
  private: { label: 'Private / venture', color: '#1D4ED8' },
  'pe-owned': { label: 'PE-owned', color: '#C2410C' },
  acquired: { label: 'Acquired', color: '#6B7280' },
  pending: { label: 'Sale pending', color: '#B45309' },
};
export const VENDOR_STATUSES: VendorStatus[] = ['public', 'private', 'pe-owned', 'acquired', 'pending'];
/** Singular noun for counts: "41 public", not "41 publics". */
export const STATUS_NOUN: Record<VendorStatus, string> = {
  public: 'public',
  private: 'private',
  'pe-owned': 'PE-owned',
  acquired: 'acquired',
  pending: 'pending',
};

export const LAYER_META: Record<LayerId, Meta> = {
  identity_access: { label: 'Identity & Access', color: '#0F6E56' },
  software_cloud: { label: 'Software, Cloud & Network', color: '#1D4ED8' },
  exposure_defense: { label: 'Exposure & Defense', color: '#C2410C' },
  data_trust: { label: 'Data, Risk & Trust', color: '#7C3AED' },
  services: { label: 'Services', color: '#78716C' },
};
export const LAYER_ORDER: LayerId[] = ['identity_access', 'software_cloud', 'exposure_defense', 'data_trust', 'services'];

export const PUB_META: Record<PublisherType, Meta> = {
  investor: { label: 'Investor / VC', color: '#0F6E56' },
  analyst: { label: 'Analyst firm', color: '#1D4ED8' },
  government: { label: 'Government / public', color: '#7C3AED' },
  media: { label: 'Media', color: '#C2410C' },
  vendor: { label: 'Vendor', color: '#78716C' },
};
export const PUB_TYPES: PublisherType[] = ['investor', 'analyst', 'government', 'media', 'vendor'];

export const KIND_META: Record<ReportKind, Meta> = {
  report: { label: 'Report', color: '#1D4ED8' },
  article: { label: 'Article', color: '#78716C' },
  grant: { label: 'Grant / funding call', color: '#0F6E56' },
  podcast: { label: 'Podcast', color: '#7C3AED' },
  newsletter: { label: 'Newsletter', color: '#C2410C' },
};
export const REPORT_KINDS: ReportKind[] = ['report', 'article', 'grant', 'podcast', 'newsletter'];

export const VOICE_META: Record<VoiceKind, { label: string; singular: string; color: string }> = {
  vc: { label: 'Venture investors', singular: 'VC', color: '#0F6E56' },
  angel: { label: 'Angel investors', singular: 'Angel', color: '#B45309' },
  analyst: { label: 'Analysts', singular: 'Analyst', color: '#1D4ED8' },
  operator: { label: 'Operators', singular: 'Operator', color: '#C2410C' },
  media: { label: 'Media & newsletters', singular: 'Media', color: '#7C3AED' },
};
export const VOICE_KINDS: VoiceKind[] = ['vc', 'angel', 'analyst', 'operator', 'media'];

export const EVENT_META: Record<EventKind, { label: string; short: string; color: string }> = {
  conference: { label: 'Conference', short: 'Conference', color: '#1D4ED8' },
  investor: { label: 'Investor / start-up', short: 'Investor', color: '#0F6E56' },
  community: { label: 'Community meetup', short: 'Meetup', color: '#C2410C' },
  vendor: { label: 'Vendor event', short: 'Vendor', color: '#78716C' },
  government: { label: 'Government / policy', short: 'Policy', color: '#7C3AED' },
};
export const EVENT_KINDS: EventKind[] = ['conference', 'investor', 'community', 'vendor', 'government'];
export const EVENT_FORMATS: EventFormat[] = ['in-person', 'hybrid', 'virtual'];
export const EVENT_FORMAT_LABEL: Record<EventFormat, string> = { 'in-person': 'In person', hybrid: 'Hybrid', virtual: 'Online' };
export const EVENT_COSTS: EventCost[] = ['free', 'paid', 'invite'];
export const EVENT_COST_LABEL: Record<EventCost, string> = {
  free: 'Free',
  paid: 'Paid',
  invite: 'Invitation or application',
  unknown: 'Tickets not checked',
};
export const EVENT_REGIONS: EventRegion[] = ['north-america', 'europe', 'middle-east', 'asia-pacific', 'latin-america', 'africa', 'other', 'online'];
export const EVENT_REGION_LABEL: Record<EventRegion, string> = {
  'north-america': 'North America',
  europe: 'Europe',
  'middle-east': 'Middle East',
  'asia-pacific': 'Asia-Pacific',
  'latin-america': 'Latin America',
  africa: 'Africa',
  other: 'Elsewhere',
  online: 'Online',
};
export const EVENT_PLATFORM_LABEL: Record<string, string> = { luma: 'Luma', partiful: 'Partiful', eventbrite: 'Eventbrite', meetup: 'Meetup' };

/** Tinted chip background from a solid hue. */
export function tint(color: string, amount = 13): string {
  return `color-mix(in srgb, ${color} ${amount}%, white)`;
}
