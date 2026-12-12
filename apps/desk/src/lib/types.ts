import type { components } from './api-schema';

type S = components['schemas'];
export type StaffOrder = S['StaffOrder'];
export type OrderStatus = S['OrderStatusEnum'];
export type Overview = S['Overview'];
export type Deliveries = S['Deliveries'];
export type PickupPoint = S['PickupPoint'];
export type Session = S['Session'];
