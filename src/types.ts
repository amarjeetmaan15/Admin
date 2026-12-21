export type UiLanguage = 'EN' | 'HI' | 'PA';

export interface Session {
  access: string;
  refresh: string;
  expiresAt: number; // epoch seconds
}

export interface PlaceNames {
  en?: string;
  hi?: string;
  pa?: string;
  [key: string]: string | undefined;
}

export interface PlacePayload {
  id: string;
  kind?: string;
  name?: PlaceNames;
  aliases?: string[];
  city?: string | null;
  district?: string | null;
  [key: string]: unknown;
}

export interface PlaceRow {
  id: string;
  kind: string;
  names: PlaceNames;
  city: string | null;
  district: string | null;
  payload: PlacePayload;
}

export interface RouteStopItem {
  place: string;
  time?: string | null;
}

export interface RoutePayload {
  id: string;
  from: string;
  to: string;
  time?: string | null;
  arrive?: string | null;
  service?: string;
  routeName?: string;
  stops?: Array<RouteStopItem | string>;
  [key: string]: unknown;
}

export interface RouteRow {
  id: string;
  payload: RoutePayload;
  fromId: string;
  toId: string;
  time: string | null;
}

export interface StopDraft {
  uid: string;
  placeId: string | null;
  name: string;
  time: string;
}

export type ReviewTable =
  | 'route_submissions'
  | 'correction_submissions'
  | 'bus_operator_submissions'
  | 'feedback_submissions';

export type ReviewStatus = 'pending' | 'reviewed' | 'approved' | 'rejected' | 'deleted';

export interface ReviewItem {
  id: string;
  status?: ReviewStatus;
  created_at?: string;
  from_text?: string;
  to_text?: string;
  from_id?: string;
  to_id?: string;
  start_time?: string;
  service_name?: string;
  stops?: Array<Record<string, unknown> | string>;
  proposed_stops?: Array<Record<string, unknown> | string>;
  phone?: string;
  submission_type?: string;
  request_type?: string;
  route_id?: string;
  stop_id?: string;
  before_stop_id?: string;
  after_stop_id?: string;
  missing_place_name?: string;
  missing_time?: string;
  corrected_time?: string;
  notes?: string;
  change_summary?: string;
  route_text?: string;
  operator_name?: string;
  bus_type?: string;
  bus_types?: string[];
  seat_type?: string;
  sleeper_count?: string | number;
  seater_count?: string | number;
  location?: string;
  whatsapp?: string;
  details?: string;
  category?: string;
  message?: string;
  related_route?: string;
  contact?: string;
  [key: string]: unknown;
}

export interface BusOperator {
  id: string;
  operator_name?: string;
  service_name?: string;
  bus_types?: string[];
  bus_type?: string;
  location?: string;
  phone?: string;
  whatsapp?: string | null;
  details?: string | null;
  active?: boolean;
}

export interface HistoryItem {
  id?: string | number;
  revision: number;
  entity_type: string;
  entity_id: string;
  operation: string;
  source?: string;
  created_at?: string;
  admin_email?: string;
  actor?: string;
  admin_id?: string;
  before?: Record<string, unknown> | null;
  payload?: Record<string, unknown> | null;
}

export interface SyncDevice {
  device_id?: string;
  app_version?: string;
  last_success_revision?: number;
  last_seen_at?: string;
  last_error?: string | null;
}

export interface SyncErrorRecord {
  device_id: string;
  revision: number;
  entity_type: string;
  entity_id: string;
  status: string;
  error_code?: string;
  error_message?: string;
  attempts?: number;
  next_retry_at?: string;
}

export interface SyncRecycleItem {
  id: number;
  archived_at?: string;
  snapshot?: SyncErrorRecord;
}

export interface RecycleEntityItem {
  id: number;
  entity_type: string;
  entity_id: string;
  deleted_at?: string;
  payload?: Record<string, unknown>;
}

export interface AdConfig {
  my?: {
    enabled?: boolean;
    category?: 'general' | 'bus_route' | 'bus_operator';
    poster_url?: string;
    start_date?: string;
    end_date?: string;
    close_delay?: number;
    check_route_enabled?: boolean;
    target_id?: string;
    route_id?: string;
    call_enabled?: boolean;
    phone?: string;
    link_enabled?: boolean;
    url?: string;
    link_label?: string;
    [key: string]: unknown;
  };
  startio?: {
    app_id?: string;
    banner_enabled?: boolean;
    main_banner_enabled?: boolean;
    book_bus_banner_enabled?: boolean;
    native_enabled?: boolean;
    results_native_enabled?: boolean;
    fullscreen_enabled?: boolean;
    bus_every?: number;
    fullscreen_every?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface AnalyticsEvent {
  id?: string | number;
  created_at: string;
  event_name: string;
  section?: string;
  session_id?: string;
  properties?: Record<string, unknown>;
  app_version?: string;
  platform?: string;
}

export type HomeTab = 'operations' | 'advertisement' | 'analytics';

export type ScreenName =
  | 'home'
  | 'route-list'
  | 'find-route'
  | 'route-detail'
  | 'route-editor'
  | 'route-preview'
  | 'correction-route-list'
  | 'place-list'
  | 'place-detail'
  | 'place-editor'
  | 'place-preview'
  | 'recycle'
  | 'reviews'
  | 'review-bus-edit'
  | 'bus-directory'
  | 'bus-operator-form'
  | 'history'
  | 'errors';

export interface RouteEditorState {
  oldRoute: RouteRow | null;
  copy: boolean;
  reverse: boolean;
  drafts: StopDraft[];
  service: string;
  reviewRequest: { table: ReviewTable; item: ReviewItem } | null;
  stableRouteId: string;
  backTo: ScreenName;
}

export interface PlaceEditorState {
  oldPlace: PlaceRow | null;
  kind: 'stand' | 'village' | 'city' | 'other';
  en: string;
  hi: string;
  pa: string;
  backTo: ScreenName;
}
