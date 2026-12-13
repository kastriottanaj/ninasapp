import type { components } from './api-schema';

type S = components['schemas'];
export type StaffOrder = S['StaffOrder'];
export type OrderStatus = S['OrderStatusEnum'];
export type Overview = S['Overview'];
export type Deliveries = S['Deliveries'];
export type PickupPoint = S['PickupPoint'];
export type Session = S['Session'];
export type Channel = S['ChannelEnum'];
export type ChannelState = S['StateEnum'];
export type ChannelStatus = S['ChannelStatus'];
export type ThreadSummary = S['ThreadSummary'];
export type ThreadDetail = S['ThreadDetail'];
export type InboxMessage = S['InboxMessage'];
export type StaffMenu = S['StaffMenu'];
export type StaffMenuItem = S['StaffMenuItem'];
export type StaffCategory = S['StaffCategory'];
export type StaffZone = S['StaffZone'];
