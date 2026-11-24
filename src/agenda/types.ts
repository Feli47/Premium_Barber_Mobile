export type Account = { id: string; name: string; email: string; role: string; active: boolean; barberId?: string | null };

export type Appointment = {
  id: string; userId: string; barberId: string; serviceId: string; serviceName: string;
  date: string; time: string; price: number; status: string; assignedRandom: boolean;
  clientName?: string; walkIn?: boolean;
};

export type Barber = { id: string; name: string; initials: string };
export type Service = { id: string; name: string; price: number };
export type Block = { id?: string; barberId: string; date: string; start: string; end: string; reason?: string };
export type Product = {
  id: string; name: string; category: string; description: string; size: string;
  price: number; stock: number; active: boolean; shape: string;
};
export type Confirmation = {
  id: string; userId: string; recipient: string; subject: string; body: string;
  status: string; createdAt: string;
};
export type Problem = { code?: string; title?: string; message?: string; detail?: string; action?: string };
export type Snapshot = {
  user: Account | null;
  data: {
    appointments: Appointment[];
    blocks: Block[];
    bookingBarbers: Barber[] | null;
    bookingServices: Service[] | null;
    products: Product[];
    notifications: Confirmation[];
    scheduleProblem?: Problem | null;
    commerceProblem?: Problem | null;
    notificationsProblem?: Problem | null;
  };
};
export type Selection = Pick<Appointment, 'date' | 'time' | 'barberId' | 'serviceId' | 'assignedRandom'>;
export type Reservation = {
  serviceId: string; barberId: string; date: string; time: string; expectedPrice: number;
  requestId: string; editId?: string; expectedSelection?: Selection;
};
export type LoginInput = { email: string; password: string };

export type WalkIn = { clientName: string; date: string; time: string; serviceId: string; expectedPrice: number; requestId: string };
export type StaffRole = 'barber' | 'admin';
export type ReportPeriod = { from: string; to: string };
export type BarberResults = { start: string; end: string; cuts: number; services: number; income: number; cancellations: number };
export type MetricRow = { key: string; label: string; count: number; amount: number };
export type DateWindow = { start: string; end: string; count: number };
export type AnalyticsReport = {
  start: string; end: string; windowDays: number; cuts: number; completedServices: number;
  serviceIncome: number; productIncome: number; totalIncome: number; productUnits: number; salesCount: number;
  cancellationCount: number; reservationCount: number;
  incomeByBarber: MetricRow[]; incomeByProduct: MetricRow[]; cancellationsByBarber: MetricRow[];
  cancellationsByWeekday: MetricRow[]; cancellationsByDate: MetricRow[]; cancellationsByTime: MetricRow[];
  reservationsByTime: MetricRow[]; reservationsByDate: MetricRow[]; peakWindows: DateWindow[]; peakReservationDays: MetricRow[];
};
