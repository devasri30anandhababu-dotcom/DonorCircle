export type UserRole = 'DONOR' | 'ORGANIZER' | 'ADMIN';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string;
  role: UserRole;
  accountStatus: string;
  organizerStatus?: string | null;
  organizationName?: string | null;
}

export interface DonationCamp {
  id: number;
  organizerId: number;
  organizerName: string;
  organizerType?: string;
  title: string;
  description: string;
  campDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  fullAddress: string;
  city: string;
  maxCapacity: number;
  registeredCount: number;
  availableSlots: number;
  requiredBloodGroups: string | null;
  contactInfo: string;
  donorInstructions: string | null;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  reviewReason: string | null;
  myRegistrationId?: number | null;
  myRegistrationStatus?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyRequest {
  id: number;
  organizationName: string;
  requiredBloodGroup: string;
  unitsNeeded: number;
  city: string;
  requiredDate: string;
  urgency: 'STANDARD' | 'HIGH' | 'CRITICAL';
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED' | 'FULFILLED' | 'EXPIRED';
  contactInstructions: string;
  clinicalReference: string | null;
  reviewNotes: string | null;
  responseCount: number;
  myResponseStatus?: string | null;
  createdAt: string;
}

export interface CampRegistration {
  id: number;
  campId: number;
  campTitle: string;
  campDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  city: string;
  organizerName: string;
  donorId: number;
  donorName: string;
  donorBloodGroup: string;
  donorCity: string;
  registrationCode: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  attendanceMarked: boolean;
  rejectionReason: string | null;
  donorNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DonationRecord {
  id: number;
  registrationId: number;
  registrationCode: string;
  campId: number;
  campTitle: string;
  venueName: string;
  city: string;
  organizerName: string;
  donationDate: string;
  screeningOutcome: string;
  completionStatus: 'COMPLETED' | 'DEFERRED' | 'CANCELLED';
  medicalNotes: string | null;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  referenceType: string | null;
  referenceId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ComplaintItem {
  id: number;
  reporterName: string;
  reporterEmail: string;
  category: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  resolutionNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityItem {
  id: number;
  actorRole: string | null;
  actorName: string;
  action: string;
  entityType: string | null;
  entityId: number | null;
  details: string | null;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
