export type UserRole = 'consumer' | 'rider' | 'admin';

export type ProductCategory = 'milk' | 'dairy';
export type SubscriptionFrequency = 'daily' | 'alternate' | 'weekdays';
export type SubscriptionStatus = 'active' | 'cancelled';
export type ExceptionKind = 'skip' | 'pause' | 'addon';
export type OrderStatus = 'scheduled' | 'delivered' | 'not_delivered';
export type FailureReason =
  | 'customer_unavailable'
  | 'gate_locked'
  | 'address_not_found'
  | 'missed_delivery_window';

export type WalletTxType =
  | 'recharge'
  | 'recharge_bonus'
  | 'delivery_debit'
  | 'offer_discount'
  | 'manual_credit'
  | 'manual_debit'
  | 'milestone_reward';

export type OfferType = 'intro_price' | 'recharge_bonus';

export interface Profile {
  id: string;
  role: UserRole;
  phone: string;
  name: string;
  address_line: string | null;
  lat: number | null;
  lng: number | null;
  delivery_instructions: string | null;
  route_id: string | null;
  route_seq: number | null;
  address_key: string | null;
  device_id: string | null;
  created_at: string;
}
