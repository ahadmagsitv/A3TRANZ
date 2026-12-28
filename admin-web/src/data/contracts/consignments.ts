import type { ContainerEntry, ContainerSize } from "@a3/domain";
import type { JobStatus, JobType, Priority, TimelineEvent } from "./jobs";

export interface ConsignmentContainer {
  jobId: string;
  seq: number;
  containerNo: string;
  size: ContainerSize;
  driverId: string | null;
  /** Everyone on this container, in leg order. More than one when the legs are split. */
  driverIds: string[];
  truckId: string | null;
  chassisId: string | null;
  status: JobStatus;
  stage: string;
  price: number;
  /** Driver pay on this container; starts as the consignment's legs. */
  legs: LegAmounts;
  live: boolean;
}

export interface LegAmounts {
  pickup: number;
  loading: number;
  delivery: number;
}

export interface ConsignmentDetails {
  title: string;
  description: string;
  bookingNo: string;
  customerRef: string;
  startAt: string;
  dueAt: string;
  priority: Priority;
}

export interface Consignment extends ConsignmentDetails {
  id: string;
  type: JobType;
  customerId: string;
  pickupLocation: string;
  deliveryLocation: string;
  rate: number;
  legs: LegAmounts;
  customerRate: number | null;
  createdAt: string;
  containers: ConsignmentContainer[];
  activity: TimelineEvent[];
}

export interface ConsignmentDraft extends ConsignmentDetails {
  type: JobType;
  customerId: string;
  pickupLocation: string;
  deliveryLocation: string;
  mapQuery: string | null;
  rate: number;
  legs: LegAmounts;
  customerRate: number | null;
  notifyCustomer: boolean;
  containers: ContainerEntry[];
}

/** The driver of each leg. The same id three times when one driver runs the whole job. */
export type LegDrivers = Record<keyof LegAmounts, string>;

export interface ContainerAssignment {
  jobId: string;
  legDrivers: LegDrivers;
  /** Left out when the container keeps the pay it already has. Otherwise the job's price becomes their sum. */
  legAmounts?: LegAmounts;
  truckId: string;
  chassisId: string;
}

export interface ConsignmentsRepo {
  list(): Promise<Consignment[]>;
  get(id: string): Promise<Consignment | null>;
  create(draft: ConsignmentDraft): Promise<Consignment>;
  update(id: string, details: ConsignmentDetails): Promise<Consignment>;
  addContainers(id: string, containers: ContainerEntry[]): Promise<Consignment>;
  assign(id: string, assignments: ContainerAssignment[]): Promise<Consignment>;
}
