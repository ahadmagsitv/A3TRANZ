import type { ContainerSize } from "@a3/domain";
import type { JobStatus, JobType, Priority, TimelineEvent } from "./jobs";

export interface ConsignmentContainer {
  jobId: string;
  seq: number;
  /** Empty until it is known. The driver cannot confirm pickup without it. */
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
  startAt: string;
  dueAt: string;
  customerRate: number | null;
  live: boolean;
}

export interface LegAmounts {
  pickup: number;
  /** Exports only: an import has no loading step, so no loading pay. */
  loading?: number;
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
  /** How many jobs to create, all unassigned and without a container number. */
  jobCount: number;
  size: ContainerSize;
}

/** What the office fills in to put one job of a consignment on the road. */
export interface JobAssignment {
  containerNo: string;
  size: ContainerSize;
  startAt: string;
  dueAt: string;
  /** Left out when the role may not see what the customer is billed. */
  customerRate?: number | null;
  price: number;
  legs: { kind: keyof LegAmounts; amount: number; driverId: string }[];
  truckId: string;
  chassisId: string;
}

export interface ConsignmentsRepo {
  list(): Promise<Consignment[]>;
  get(id: string): Promise<Consignment | null>;
  create(draft: ConsignmentDraft): Promise<Consignment>;
  update(id: string, details: ConsignmentDetails): Promise<Consignment>;
  assignJob(id: string, jobId: string, job: JobAssignment): Promise<Consignment>;
  /** One more job, already assigned. */
  addJob(id: string, job: JobAssignment): Promise<Consignment>;
}
