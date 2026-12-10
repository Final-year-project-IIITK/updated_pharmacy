import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler } from 'chart.js';
import { Line } from 'react-chartjs-2';
import BatchPackageScanner, { exactMedicineMatch } from './components/BatchPackageScanner';
import InventoryCamera from './components/InventoryCamera';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler);

type Summary = {
    medicines: number;
    batches: number;
    total_units: number;
    low_stock_items: number;
    near_expiry_batches: number;
    monthly_consumption: number;
    forecast_signal: string;
};

type User = {
    id: number;
    username: string;
    full_name: string;
    email?: string | null;
    role: 'admin' | 'pharmacist' | string;
    pharmacy_id?: number | null;
    active: boolean;
};

type UserFormState = { id?: number; username: string; full_name: string; email: string; role: string; password: string };
type PackageScanRecord = {
    id: number;
    medicine_name: string | null;
    batch_number: string | null;
    expiry_date: string | null;
    created_at: string;
};
type Page = 'welcome' | 'dashboard' | 'medicines' | 'batches' | 'expiry' | 'dispense' | 'sales' | 'finance' | 'business' | 'import' | 'suppliers' | 'transactions' | 'departments' | 'reports' | 'reference' | 'users' | 'procurement' | 'audit' | 'camera' | 'scans';

const pageNames: Page[] = ['welcome', 'dashboard', 'medicines', 'batches', 'expiry', 'dispense', 'sales', 'finance', 'business', 'import', 'suppliers', 'transactions', 'departments', 'reports', 'reference', 'users', 'procurement', 'audit', 'camera', 'scans'];
const translations = {
    en: { workspace: 'My workspace', dashboard: 'Dashboard', medicines: 'Medicines', batches: 'Batches', expiry: 'Expiry & waste', dispense: 'FEFO Dispensing', import: 'Import CSV', suppliers: 'Suppliers', transactions: 'Transactions', reference: 'Reference Data', users: 'Team & Access', reports: 'Reports', camera: 'Camera count', scans: 'Package scan records', signOut: 'Sign out', control: 'ArogyaMitra Control Centre', language: 'Language' },
    hi: { workspace: 'मेरा कार्यक्षेत्र', dashboard: 'डैशबोर्ड', medicines: 'दवाइयाँ', batches: 'बैच', expiry: 'समाप्ति व अपशिष्ट', dispense: 'FEFO वितरण', import: 'CSV आयात', suppliers: 'आपूर्तिकर्ता', transactions: 'लेन-देन', reference: 'संदर्भ डेटा', users: 'टीम और पहुँच', reports: 'रिपोर्ट', camera: 'कैमरा गणना', scans: 'पैकेज स्कैन रिकॉर्ड', signOut: 'लॉग आउट', control: 'आरोग्यमित्र नियंत्रण केंद्र', language: 'भाषा' },
    bn: { workspace: 'আমার কর্মক্ষেত্র', dashboard: 'ড্যাশবোর্ড', medicines: 'ওষুধ', batches: 'ব্যাচ', expiry: 'মেয়াদ ও বর্জ্য', dispense: 'FEFO বিতরণ', import: 'CSV আমদানি', suppliers: 'সরবরাহকারী', transactions: 'লেনদেন', reference: 'রেফারেন্স তথ্য', users: 'দল ও প্রবেশাধিকার', reports: 'রিপোর্ট', camera: 'ক্যামেরা গণনা', scans: 'প্যাকেজ স্ক্যান রেকর্ড', signOut: 'লগ আউট', control: 'আরোগ্যমিত্র নিয়ন্ত্রণ কেন্দ্র', language: 'ভাষা' },
} as const;

type Medicine = {
    id: number;
    name: string;
    sku: string;
    category: string;
    unit: string;
    reorder_level: number;
    ideal_stock: number;
    active: boolean;
    description?: string | null;
    created_at: string;
};

type Supplier = {
    id: number;
    company_name: string;
    contact_person: string;
    phone: string;
    email: string;
    gst_number: string;
    address: string;
    active: boolean;
    waste_vendor?: boolean;
    waste_license_number?: string | null;
};

type Department = {
    id: number;
    name: string;
    floor: string;
    contact_extension: string;
};

type Location = {
    id: number;
    code: string;
    name: string;
    temperature_zone: string;
    notes?: string | null;
};

type PurchaseOrder = {
    id: number;
    po_number: string;
    supplier_name: string;
    order_date: string;
    total_amount: number;
    status: string;
};

type ProcurementRequest = {
    id: number;
    request_number: string;
    supplier_name: string;
    supplier_email: string;
    trigger_summary: string;
    item_lines: { medicine_id: number; medicine_name: string; sku: string; quantity: number; unit_price: number; line_total: number; reason: string }[];
    estimated_total: number;
    status: string;
    admin_notified_at?: string | null;
    sent_at?: string | null;
    invoice_number?: string | null;
};

type Transaction = {
    id: number;
    transaction_date: string;
    medicine_id: number;
    medicine_name?: string | null;
    transaction_type: string;
    quantity: number;
    reference: string;
    department?: string | null;
    note?: string | null;
};

type Category = {
    id: number;
    name: string;
    description?: string | null;
};

type Insight = {
    total_medicines: number;
    total_batches: number;
    total_suppliers: number;
    total_transactions: number;
    total_purchase_orders: number;
    total_departments: number;
    total_locations: number;
};

type Batch = {
    id: number;
    medicine_id: number;
    medicine_name?: string | null;
    batch_number: string;
    supplier: string;
    quantity: number;
    unit_price: number;
    recovery_unit_price: number;
    received_on: string;
    expiry_date: string;
    manufactured_on?: string | null;
    detected_expiry_date?: string | null;
    detected_expiry_text?: string | null;
    package_size?: string | null;
    package_barcode?: string | null;
    location: string;
    disposal_status?: string;
    disposal_method?: string | null;
    disposal_reference?: string | null;
    disposed_on?: string | null;
    available_quantity?: number | null;
    created_at: string;
};
type Activity = { id: number; action_time: string; action: string; entity_name: string; entity_id: number; description: string };
type ExpiryBand = 'green' | 'yellow' | 'red' | 'black';
type ExpiryBatch = Batch & { daysLeft: number; expiryBand: ExpiryBand; expiryLabel: string };
type ExpirySupplier = { supplier: string; totalBatches: number; expiredBatches: number; nearExpiryBatches: number; totalQuantity: number; nextExpiry: string | null };
type DepartmentInventory = { id: number; department: string; medicine_id: number; medicine_name: string; batch_number: string; quantity: number; updated_at: string };
type FinancialSummary = { sales_total: number; sales_count: number; purchases_total: number; purchase_count: number };
type TaxProfile = { id: number; pharmacy_id: number; gstin?: string | null; legal_name?: string | null; default_gst_rate: number; state_code?: string | null };
type AccountingSummary = { sales_total: number; payments_received: number; debit_total: number; credit_total: number; gst_total: number; outstanding: number };
type Customer = { id: number; pharmacy_id: number; name: string; phone?: string | null; email?: string | null; loyalty_points: number; credit_limit: number; active: boolean };
type Prescription = { id: number; pharmacy_id: number; patient_name: string; doctor_name?: string | null; prescription_number: string; medicine_summary: string; prescribed_on: string; customer_id?: number | null; notes?: string | null; status: string };
type PaymentRecord = { id: number; pharmacy_id: number; reference: string; amount: number; method: string; invoice_number?: string | null; provider?: string | null; status: string };
type ExchangeListing = { id: number; pharmacy_id: number; medicine_id: number; quantity: number; asking_price: number; listing_type: string; notes?: string | null; status: string };

type Pharmacy = { id: number; name: string; hospital_name?: string | null; licence_number?: string | null; address?: string | null; country?: string | null; active: boolean };
type Equipment = { id: number; name: string; asset_number: string; equipment_type: string; waste_category: string; quantity: number; unit: string; expiry_date?: string | null; condition: string; waste_status: string; location: string };
type WastePickup = { id: number; pickup_number: string; vendor_name: string; vendor_contact: string; scheduled_date: string; waste_category: string; item_summary: string; status: string; manifest_number?: string | null; certificate_reference?: string | null; equipment_ids: number[]; batch_ids: number[]; notes?: string | null };
type AuditLog = { id: number; action_time: string; actor_username: string; pharmacy_id: number | null; action: string; entity_name: string; entity_id: number; description: string };

type SmtpStatus = { configured: boolean; host: string; port: number; use_tls: boolean; username_configured: boolean; from_email: string };

type AlertItem = {
    id: number;
    medicine_id: number;
    medicine_name: string;
    batch_id?: number | null;
    batch_number?: string | null;
    alert_type: 'low_stock' | 'near_expiry';
    severity: 'low' | 'medium' | 'high';
    message: string;
    due_on?: string | null;
    quantity: number;
};

type Forecast = {
    medicine_id: number;
    medicine_name: string;
    recent_daily_avg: number;
    points: { horizon_days: number; predicted_quantity: number }[];
    recommendation: number;
};

type SaleInvoice = {
    invoice_number: string;
    buyer_name: string;
    buyer_phone?: string | null;
    medicine_name: string;
    sku: string;
    batch_number: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    sold_by: string;
    sold_at: string;
    customer_id?: number | null;
    items: SaleInvoiceLine[];
};

type SaleInvoiceLine = {
    medicine_id: number | null;
    medicine_name: string;
    sku: string;
    batch_number: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
};

function parseInvoiceDate(value: string): Date {
    const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
    return new Date(hasTimezone ? value : `${value}Z`);
}

export function splitSaleInvoicesByDay(
    invoices: SaleInvoice[],
    now: Date = new Date(),
): { today: SaleInvoice[]; previous: SaleInvoice[] } {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const today: SaleInvoice[] = [];
    const previous: SaleInvoice[] = [];

    invoices.forEach((invoice) => {
        const soldAt = parseInvoiceDate(invoice.sold_at).getTime();
        if (soldAt >= startOfToday && soldAt < startOfTomorrow) {
            today.push(invoice);
        } else {
            previous.push(invoice);
        }
    });

    return { today, previous };
}

type SaleCartLine = {
    medicine_id: number;
    lookup: string;
    medicine_name: string;
    sku: string;
    quantity: number;
    unit_price: number;
    available_quantity: number;
};

type LoginResponse = {
    access_token: string;
    token_type: string;
    user: User;
};

type AuthMeResponse = {
    user: User;
};

type MedicineFormState = {
    id?: number;
    name: string;
    sku: string;
    category: string;
    unit: string;
    reorder_level: string;
    ideal_stock: string;
    active: boolean;
    description: string;
};

type BatchFormState = {
    id?: number;
    medicine_id: string;
    batch_number: string;
    supplier: string;
    quantity: string;
    unit_price: string;
    recovery_unit_price: string;
    received_on: string;
    expiry_date: string;
    manufactured_on: string;
    detected_expiry_date: string;
    detected_expiry_text: string;
    package_size: string;
    package_barcode: string;
    location: string;
};

type DashboardData = {
    summary: Summary;
    insights: Insight;
    medicines: Medicine[];
    batches: Batch[];
    alerts: AlertItem[];
    forecast: Forecast | null;
    suppliers: Supplier[];
    departments: Department[];
    locations: Location[];
    purchaseOrders: PurchaseOrder[];
    transactions: Transaction[];
    categories: Category[];
    activities: Activity[];
};

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1';
const TOKEN_KEY = 'pharmacy_auth_token';
const USER_KEY = 'pharmacy_auth_user';
const rolePresets = [
    { username: 'admin', password: 'admin123', label: 'Admin' },
    { username: 'pharmacist', password: 'pharmacist123', label: 'Pharmacist' },
    { username: 'platformadmin', password: 'platform123', label: 'Platform Admin' },
];

const emptyMedicineForm: MedicineFormState = {
    name: '',
    sku: '',
    category: '',
    unit: 'tablet',
    reorder_level: '25',
    ideal_stock: '100',
    active: true,
    description: '',
};

const emptyBatchForm: BatchFormState = {
    medicine_id: '',
    batch_number: '',
    supplier: '',
    quantity: '0',
    unit_price: '50',
    recovery_unit_price: '5',
    received_on: new Date().toISOString().slice(0, 10),
    expiry_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 90).toISOString().slice(0, 10),
    manufactured_on: '',
    detected_expiry_date: '',
    detected_expiry_text: '',
    package_size: '',
    package_barcode: '',
    location: 'Main Store',
};

async function apiRequest<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(init?.headers ?? {}),
        },
    });

    if (!response.ok) {
        const message = await response.text();
        let detail: string | undefined;
        try {
            const parsed = JSON.parse(message) as { detail?: unknown };
            detail = formatApiErrorDetail(parsed.detail);
        } catch {
            detail = undefined;
        }
        throw new Error(detail || message || `Request failed with status ${response.status}`);
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json() as Promise<T>;
}

export function formatApiErrorDetail(detail: unknown): string | undefined {
    if (typeof detail === 'string') {
        return detail;
    }
    if (!Array.isArray(detail)) {
        return undefined;
    }
    const messages = detail.flatMap((item) => {
        if (typeof item !== 'object' || item === null) {
            return [];
        }
        const validationError = item as { loc?: unknown; msg?: unknown };
        if (typeof validationError.msg !== 'string') {
            return [];
        }
        const location = Array.isArray(validationError.loc)
            ? validationError.loc.slice(1).filter((part): part is string | number => typeof part === 'string' || typeof part === 'number').join('.')
            : '';
        return [location ? `${location}: ${validationError.msg}` : validationError.msg];
    });
    return messages.length ? messages.join('; ') : undefined;
}

async function downloadFile(path: string, token: string | null) {
    const response = await fetch(`${API_BASE}${path}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = path.split('/').pop() ?? 'report';
    anchor.click();
    URL.revokeObjectURL(url);
}

export function getExpirySnapshot(expiryDate: string, disposalStatus?: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(`${expiryDate}T00:00:00`);
    const daysLeft = Math.round((expiry.getTime() - today.getTime()) / 86400000);
    if (disposalStatus === 'disposed') {
        return { daysLeft, expiryBand: 'black' as const, expiryLabel: 'Disposed' };
    }
    if (daysLeft < 0) {
        return { daysLeft, expiryBand: 'black' as const, expiryLabel: 'Expired' };
    }
    if (daysLeft <= 90) {
        return { daysLeft, expiryBand: 'red' as const, expiryLabel: 'Under 3 months' };
    }
    if (daysLeft <= 180) {
        return { daysLeft, expiryBand: 'yellow' as const, expiryLabel: '3-6 months' };
    }
    return { daysLeft, expiryBand: 'green' as const, expiryLabel: 'Healthy' };
}

export function filterMedicinesByQuery<T extends Pick<Medicine, 'name' | 'sku' | 'category' | 'description'>>(
    medicines: T[],
    query: string,
): T[] {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
        return medicines;
    }
    return medicines.filter((medicine) =>
        `${medicine.name} ${medicine.sku} ${medicine.category} ${medicine.description ?? ''}`
            .toLowerCase()
            .includes(normalizedQuery),
    );
}

export function upsertMedicineInList(
    medicines: Medicine[],
    savedMedicine: Medicine,
): { medicines: Medicine[]; created: boolean } {
    const created = !medicines.some((medicine) => medicine.id === savedMedicine.id);
    return {
        medicines: [...medicines.filter((medicine) => medicine.id !== savedMedicine.id), savedMedicine]
            .sort((left, right) => left.name.localeCompare(right.name)),
        created,
    };
}

export function splitProcurementRequests<T extends Pick<ProcurementRequest, 'status'>>(
    requests: T[],
): { awaitingApproval: T[]; sent: T[] } {
    return {
        awaitingApproval: requests.filter((request) => request.status !== 'sent'),
        sent: requests.filter((request) => request.status === 'sent'),
    };
}

export default function App() {
    const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
    const [currentUser, setCurrentUser] = useState<User | null>(() => {
        const stored = localStorage.getItem(USER_KEY);
        return stored ? (JSON.parse(stored) as User) : null;
    });
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState('Ready');
    const [authUsername, setAuthUsername] = useState('admin');
    const [authPassword, setAuthPassword] = useState('admin123');
    const [selectedMedicineId, setSelectedMedicineId] = useState<number | null>(null);
    const [dashboardMedicineSearch, setDashboardMedicineSearch] = useState('');
    const [medicineSearch, setMedicineSearch] = useState('');
    const [batchSearch, setBatchSearch] = useState('');
    const [activeTab, setActiveTab] = useState<Page>(() => {
        const page = window.location.pathname.replace(/^\//, '') as Page;
        return pageNames.includes(page) ? page : 'welcome';
    });
    const [language, setLanguage] = useState<'en' | 'hi' | 'bn'>('en');
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
    const [medicineForm, setMedicineForm] = useState<MedicineFormState>(emptyMedicineForm);
    const [batchForm, setBatchForm] = useState<BatchFormState>(emptyBatchForm);
    const [editingMedicineId, setEditingMedicineId] = useState<number | null>(null);
    const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [locations, setLocations] = useState<Location[]>([]);
    const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [transactionSearch, setTransactionSearch] = useState('');
    const [transactionType, setTransactionType] = useState('All');
    const [departmentInventory, setDepartmentInventory] = useState<DepartmentInventory[]>([]);
    const [selectedDepartment, setSelectedDepartment] = useState('Emergency');
    const [categories, setCategories] = useState<Category[]>([]);
    const [insights, setInsights] = useState<Insight | null>(null);
    const [users, setUsers] = useState<User[]>([]);
    const [procurementRequests, setProcurementRequests] = useState<ProcurementRequest[]>([]);
    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
    const [packageScanRecords, setPackageScanRecords] = useState<PackageScanRecord[]>([]);
    const [packageScanRecordsLoading, setPackageScanRecordsLoading] = useState(false);
    const [packageScanRecordsError, setPackageScanRecordsError] = useState('');
    const [packageScanRefreshKey, setPackageScanRefreshKey] = useState(0);
    const packageScanRequestVersion = useRef(0);
    const [smtpStatus, setSmtpStatus] = useState<SmtpStatus | null>(null);
    const [smtpRecipient, setSmtpRecipient] = useState('');
    const [smtpSubject, setSmtpSubject] = useState('Pharmacy communication test');
    const [smtpBody, setSmtpBody] = useState('This is a test email from the pharmacy communication workspace.');
    const [userForm, setUserForm] = useState<UserFormState>({ username: '', full_name: '', email: '', role: 'pharmacist', password: '' });
    const [importFile, setImportFile] = useState<File | null>(null);
    const [dispenseLookup, setDispenseLookup] = useState('');
    const [dispenseQuantity, setDispenseQuantity] = useState('1');
    const [dispenseDepartment, setDispenseDepartment] = useState('Emergency');
    const [dispenseNote, setDispenseNote] = useState('');
    const [fefoSearch, setFefoSearch] = useState('');
    const [saleLookup, setSaleLookup] = useState('');
    const [saleQuantity, setSaleQuantity] = useState('1');
    const [salePrice, setSalePrice] = useState('0');
    const [saleSearch, setSaleSearch] = useState('');
    const [selectedSaleBatchId, setSelectedSaleBatchId] = useState<number | null>(null);
    const [saleCart, setSaleCart] = useState<SaleCartLine[]>([]);
    const [buyerName, setBuyerName] = useState('');
    const [buyerPhone, setBuyerPhone] = useState('');
    const [latestBill, setLatestBill] = useState<SaleInvoice | null>(null);
    const [financials, setFinancials] = useState<FinancialSummary | null>(null);
    const [taxProfile, setTaxProfile] = useState<TaxProfile | null>(null);
    const [accountingSummary, setAccountingSummary] = useState<AccountingSummary | null>(null);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [payments, setPayments] = useState<PaymentRecord[]>([]);
    const [saleInvoices, setSaleInvoices] = useState<SaleInvoice[]>([]);
    const [exchangeListings, setExchangeListings] = useState<ExchangeListing[]>([]);
    const [businessForm, setBusinessForm] = useState({ gstin: '', legal_name: '', default_gst_rate: '0', state_code: '', customer_name: '', customer_phone: '', customer_email: '', patient_name: '', doctor_name: '', prescription_number: '', medicine_summary: '', prescription_customer_id: '', payment_amount: '', payment_method: 'cash', payment_invoice_number: '', exchange_medicine_id: '', exchange_quantity: '1' });
    const [saleCustomerId, setSaleCustomerId] = useState('');
    const [customerSearch, setCustomerSearch] = useState('');
    const [prescriptionSearch, setPrescriptionSearch] = useState('');
    const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
    const [platformUsers, setPlatformUsers] = useState<User[]>([]);
    const [platformPharmacyForm, setPlatformPharmacyForm] = useState({ id: 0, name: '', hospital_name: '', licence_number: '', address: '', country: '' });
    const [equipment, setEquipment] = useState<Equipment[]>([]);
    const [wastePickups, setWastePickups] = useState<WastePickup[]>([]);
    const [equipmentForm, setEquipmentForm] = useState({ name: '', asset_number: '', equipment_type: 'Medical equipment', waste_category: 'General equipment', quantity: '1', unit: 'piece', expiry_date: '', condition: 'usable', location: 'Main Store' });
    const [pickupForm, setPickupForm] = useState({ vendor_name: '', vendor_contact: '', scheduled_date: new Date().toISOString().slice(0, 10), waste_category: 'Expired medicines', item_summary: '', equipment_ids: [] as number[], batch_ids: [] as number[], notes: '' });
    const [pharmacyForm, setPharmacyForm] = useState({ name: '', hospital_name: '', licence_number: '', address: '', admin_username: '', admin_full_name: '', admin_email: '', admin_password: '' });
    const [storageSearch, setStorageSearch] = useState('');
    const [expirySearch, setExpirySearch] = useState('');
    const [expiryFilter, setExpiryFilter] = useState('all');
    const [expiryScanTime, setExpiryScanTime] = useState<string | null>(null);
    const t = translations[language];

    function navigate(page: Page) {
        window.history.pushState({ page }, '', `/${page}`);
        setActiveTab(page);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    useEffect(() => {
        const syncPage = () => {
            const page = window.location.pathname.replace(/^\//, '') as Page;
            setActiveTab(pageNames.includes(page) ? page : 'welcome');
        };
        window.addEventListener('popstate', syncPage);
        return () => window.removeEventListener('popstate', syncPage);
    }, []);

    useEffect(() => {
        if (!token) {
            return;
        }
        void restoreSession();
    }, [token]);

    useEffect(() => {
        if (token) {
            if (currentUser?.role === 'platform_admin') void loadPharmacies();
            else void loadWorkspace(null);
        }
    }, [token, currentUser?.role]);

    useEffect(() => {
        if (activeTab !== 'scans' || !token) {
            return;
        }
        let cancelled = false;
        const requestVersion = ++packageScanRequestVersion.current;
        setPackageScanRecordsLoading(true);
        setPackageScanRecordsError('');
        void apiRequest<PackageScanRecord[]>('/vision/package-scans', token)
            .then((records) => {
                if (!cancelled && requestVersion === packageScanRequestVersion.current) {
                    setPackageScanRecords(records);
                }
            })
            .catch((error) => {
                if (!cancelled && requestVersion === packageScanRequestVersion.current) {
                    setPackageScanRecordsError(error instanceof Error ? error.message : 'Package scan records could not be loaded');
                }
            })
            .finally(() => {
                if (!cancelled && requestVersion === packageScanRequestVersion.current) {
                    setPackageScanRecordsLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [activeTab, token, packageScanRefreshKey]);

    useEffect(() => {
        if (!token || !selectedMedicineId || !dashboardData?.medicines.some((medicine) => medicine.id === selectedMedicineId)) {
            return;
        }
        let cancelled = false;
        void apiRequest<Forecast>(`/forecasts/${selectedMedicineId}`, token)
            .then((forecast) => {
                if (!cancelled) {
                    setDashboardData((previous) => previous ? { ...previous, forecast } : previous);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setStatus(error instanceof Error ? error.message : 'Forecast could not be loaded');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [token, selectedMedicineId, dashboardData?.medicines]);

    const selectedMedicine = useMemo(
        () => dashboardData?.medicines.find((medicine) => medicine.id === selectedMedicineId) ?? null,
        [dashboardData, selectedMedicineId],
    );

    const forecastChartData = useMemo(
        () => ({
            labels: dashboardData?.forecast?.points.map((point) => `${point.horizon_days}d`) ?? [],
            datasets: [
                {
                    label: 'Predicted consumption',
                    data: dashboardData?.forecast?.points.map((point) => point.predicted_quantity) ?? [],
                    borderColor: '#183153',
                    backgroundColor: 'rgba(24, 49, 83, 0.18)',
                    fill: true,
                    tension: 0.35,
                },
            ],
        }),
        [dashboardData],
    );

    async function restoreSession() {
        try {
            const data = await apiRequest<AuthMeResponse>('/auth/me', token, { method: 'GET' });
            setCurrentUser(data.user);
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
            setStatus(`Signed in as ${data.user.full_name}`);
        } catch {
            clearSession();
        }
    }

    async function loadWorkspace(medicineId?: number | null, roleOverride?: string): Promise<boolean> {
        if (!token) {
            return false;
        }
        setLoading(true);
        try {
            const role = roleOverride ?? currentUser?.role;
            const [summary, medicines, batches, alerts, suppliersData, departmentsData, locationsData, purchaseOrdersData, transactionsData, departmentInventoryData, categoriesData, insightsData, financialSummary, equipmentData, pickupsData] = await Promise.all([
                apiRequest<Summary>('/dashboard/summary', token),
                apiRequest<Medicine[]>('/medicines', token),
                apiRequest<Batch[]>('/batches', token),
                apiRequest<AlertItem[]>('/alerts', token),
                apiRequest<Supplier[]>('/suppliers', token),
                apiRequest<Department[]>('/departments', token),
                apiRequest<Location[]>('/locations', token),
                apiRequest<PurchaseOrder[]>('/purchase-orders', token),
                apiRequest<Transaction[]>('/transactions', token),
                apiRequest<DepartmentInventory[]>('/department-inventory', token),
                apiRequest<Category[]>('/categories', token),
                apiRequest<Insight>('/dashboard/insights', token),
                apiRequest<FinancialSummary>('/reports/financial-summary', token),
                apiRequest<Equipment[]>('/waste/equipment', token),
                apiRequest<WastePickup[]>('/waste/pickups', token),
            ]);
            let activityData: Activity[] = [];
            let activityError: string | null = null;
            try {
                activityData = await apiRequest<Activity[]>('/activity', token);
            } catch (error) {
                activityError = error instanceof Error ? `Activity feed unavailable: ${error.message}` : 'Activity feed unavailable';
            }
            const forecast = medicines[0] ? await apiRequest<Forecast>(`/forecasts/${medicineId ?? medicines[0].id}`, token) : null;
            setDashboardData({ summary, medicines, batches, alerts, forecast, suppliers: suppliersData, departments: departmentsData, locations: locationsData, purchaseOrders: purchaseOrdersData, transactions: transactionsData, categories: categoriesData, insights: insightsData, activities: activityData });
            setSuppliers(suppliersData);
            setDepartments(departmentsData);
            setLocations(locationsData);
            setPurchaseOrders(purchaseOrdersData);
            setTransactions(transactionsData);
            setDepartmentInventory(departmentInventoryData);
            setFinancials(financialSummary);
            try {
                const [tax, accounting, customerData, prescriptionData, paymentData, exchangeData, salesData] = await Promise.all([
                    apiRequest<TaxProfile | null>('/extensions/tax-profile', token),
                    apiRequest<AccountingSummary>('/extensions/accounting-summary', token),
                    apiRequest<Customer[]>('/extensions/customers', token),
                    apiRequest<Prescription[]>('/extensions/prescriptions', token),
                    apiRequest<PaymentRecord[]>('/extensions/payments', token),
                    apiRequest<ExchangeListing[]>('/extensions/exchange/listings', token),
                    apiRequest<SaleInvoice[]>('/sales', token),
                ]);
                setTaxProfile(tax);
                setBusinessForm((previous) => ({
                    ...previous,
                    gstin: tax?.gstin ?? '',
                    legal_name: tax?.legal_name ?? '',
                    default_gst_rate: String(tax?.default_gst_rate ?? 0),
                    state_code: tax?.state_code ?? '',
                }));
                setAccountingSummary(accounting);
                setCustomers(customerData);
                setPrescriptions(prescriptionData);
                setPayments(paymentData);
                setExchangeListings(exchangeData);
                setSaleInvoices(salesData);
            } catch (error) {
                setStatus(error instanceof Error ? `Business modules: ${error.message}` : 'Business modules failed to load');
            }
            setEquipment(equipmentData);
            setWastePickups(pickupsData);
            setCategories(categoriesData);
            setInsights(insightsData);
            if (currentUser?.role === 'admin') {
                const [usersData, requestsData, auditData] = await Promise.all([apiRequest<User[]>('/users', token), apiRequest<ProcurementRequest[]>('/procurement/requests', token), apiRequest<AuditLog[]>('/audit-logs', token)]);
                setUsers(usersData);
                setProcurementRequests(requestsData);
                setAuditLogs(auditData);
            }
            setSelectedMedicineId((previous) => previous ?? medicines[0]?.id ?? null);
            if (!editingMedicineId && medicines[0]) {
                setMedicineForm((previous) => (previous.id ? previous : { ...previous, active: true }));
            }
            if (!editingBatchId && medicines[0]) {
                setBatchForm((previous) => (previous.id ? previous : { ...previous, medicine_id: String(medicines[0].id) }));
            }
            if (medicineId && medicines.find((medicine) => medicine.id === medicineId)) {
                const refreshedForecast = await apiRequest<Forecast>(`/forecasts/${medicineId}`, token);
                setDashboardData((previous) => previous ? { ...previous, forecast: refreshedForecast } : previous);
            }
            setStatus(activityError ?? 'Data refreshed');
            return true;
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Failed to load workspace');
            return false;
        } finally {
            setLoading(false);
        }
    }

    async function saveTaxProfile() {
        if (!token) return;
        const defaultGstRate = Number(businessForm.default_gst_rate);
        if (!Number.isFinite(defaultGstRate) || defaultGstRate < 0 || defaultGstRate > 100) {
            setStatus('Default GST rate must be between 0 and 100');
            return;
        }
        try {
            const profile = await apiRequest<TaxProfile>('/extensions/tax-profile', token, { method: 'PUT', body: JSON.stringify({ gstin: businessForm.gstin || null, legal_name: businessForm.legal_name || null, default_gst_rate: defaultGstRate, state_code: businessForm.state_code || null }) });
            setTaxProfile(profile);
            setBusinessForm((previous) => ({ ...previous, gstin: profile.gstin ?? '', legal_name: profile.legal_name ?? '', default_gst_rate: String(profile.default_gst_rate), state_code: profile.state_code ?? '' }));
            setStatus('GST profile saved');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'GST profile save failed');
        }
    }

    async function createCustomer() {
        if (!token || !businessForm.customer_name.trim()) return;
        try {
            const customer = await apiRequest<Customer>('/extensions/customers', token, { method: 'POST', body: JSON.stringify({ name: businessForm.customer_name, phone: businessForm.customer_phone || null, email: businessForm.customer_email || null }) });
            setCustomers((previous) => [customer, ...previous]);
            setBusinessForm((previous) => ({ ...previous, customer_name: '', customer_phone: '', customer_email: '' }));
            setStatus('Customer saved');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Customer save failed');
        }
    }

    async function createPrescription() {
        if (!token || !businessForm.patient_name.trim() || !businessForm.prescription_number.trim()) return;
        try {
            const prescription = await apiRequest<Prescription>('/extensions/prescriptions', token, { method: 'POST', body: JSON.stringify({ patient_name: businessForm.patient_name, doctor_name: businessForm.doctor_name || null, prescription_number: businessForm.prescription_number, medicine_summary: businessForm.medicine_summary, prescribed_on: new Date().toISOString().slice(0, 10), customer_id: businessForm.prescription_customer_id ? Number(businessForm.prescription_customer_id) : null }) });
            setPrescriptions((previous) => [prescription, ...previous]);
            setBusinessForm((previous) => ({ ...previous, patient_name: '', doctor_name: '', prescription_number: '', medicine_summary: '', prescription_customer_id: '' }));
            setStatus('Prescription saved');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Prescription save failed');
        }
    }

    async function recordPayment() {
        if (!token || Number(businessForm.payment_amount) <= 0) return;
        try {
            const payment = await apiRequest<PaymentRecord>('/extensions/payments', token, { method: 'POST', body: JSON.stringify({ amount: Number(businessForm.payment_amount), method: businessForm.payment_method, invoice_number: businessForm.payment_invoice_number || null }) });
            setPayments((previous) => [payment, ...previous]);
            setBusinessForm((previous) => ({ ...previous, payment_amount: '' }));
            const summary = await apiRequest<AccountingSummary>('/extensions/accounting-summary', token);
            setAccountingSummary(summary);
            const salesData = await apiRequest<SaleInvoice[]>('/sales', token);
            setSaleInvoices(salesData);
            setStatus('Payment recorded');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Payment recording failed');
        }
    }

    async function handleLogin() {
        setLoading(true);
        try {
            const data = await apiRequest<LoginResponse>('/auth/login', null, {
                method: 'POST',
                body: JSON.stringify({ username: authUsername, password: authPassword }),
            });
            setToken(data.access_token);
            setCurrentUser(data.user);
            localStorage.setItem(TOKEN_KEY, data.access_token);
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
            setStatus(`Signed in as ${data.user.full_name}`);
            setSelectedMedicineId(null);
            navigate('welcome');
            await loadWorkspace(null, data.user.role);
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Login failed');
        } finally {
            setLoading(false);
        }
    }

    async function saveUser() {
        if (!token) return;
        try {
            const payload = { full_name: userForm.full_name, email: userForm.email || null, role: userForm.role, ...(userForm.id ? (userForm.password ? { password: userForm.password } : {}) : { username: userForm.username, password: userForm.password }) };
            await apiRequest(userForm.id ? `/users/${userForm.id}` : '/users', token, { method: userForm.id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
            setUserForm({ username: '', full_name: '', email: '', role: 'pharmacist', password: '' });
            await loadWorkspace(selectedMedicineId);
            setStatus('User account saved');
        } catch (error) { setStatus(error instanceof Error ? error.message : 'User save failed'); }
    }

    async function deleteUser(id: number) {
        if (!token || !window.confirm('Delete this user account?')) return;
        try { await apiRequest(`/users/${id}`, token, { method: 'DELETE' }); await loadWorkspace(selectedMedicineId); setStatus('User deleted'); }
        catch (error) { setStatus(error instanceof Error ? error.message : 'User delete failed'); }
    }

    async function loadPharmacies() {
        if (!token) return;
        try {
            const [pharmacyData, userData] = await Promise.all([
                apiRequest<Pharmacy[]>('/pharmacies', token),
                apiRequest<User[]>('/platform/users', token),
            ]);
            setPharmacies(pharmacyData);
            setPlatformUsers(userData);
        }
        catch (error) { setStatus(error instanceof Error ? error.message : 'Could not load pharmacies'); }
    }

    async function updatePlatformPharmacy() {
        if (!token || !platformPharmacyForm.id) return;
        try {
            const updated = await apiRequest<Pharmacy>(`/pharmacies/${platformPharmacyForm.id}`, token, {
                method: 'PUT',
                body: JSON.stringify({
                    name: platformPharmacyForm.name,
                    hospital_name: platformPharmacyForm.hospital_name || null,
                    licence_number: platformPharmacyForm.licence_number || null,
                    address: platformPharmacyForm.address || null,
                    country: platformPharmacyForm.country || null,
                }),
            });
            setPharmacies((previous) => previous.map((pharmacy) => pharmacy.id === updated.id ? updated : pharmacy));
            setStatus(`${updated.name} details updated`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not update pharmacy'); }
    }

    async function updatePlatformUser(user: User, changes: { active?: boolean; password?: string }) {
        if (!token) return;
        try {
            const updated = await apiRequest<User>(`/platform/users/${user.id}`, token, { method: 'PUT', body: JSON.stringify(changes) });
            setPlatformUsers((previous) => previous.map((item) => item.id === updated.id ? updated : item));
            setStatus(`${updated.username} account updated`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not update account'); }
    }

    async function resetPlatformUserPassword(user: User) {
        const password = window.prompt(`New password for ${user.username} (minimum 8 characters):`, '');
        if (!password) return;
        if (password.length < 8) { setStatus('Password must contain at least 8 characters'); return; }
        await updatePlatformUser(user, { password });
    }

    async function createPharmacy() {
        if (!token) return;
        if (!pharmacyForm.name.trim() || !pharmacyForm.admin_username.trim() || !pharmacyForm.admin_full_name.trim() || !pharmacyForm.admin_password) { setStatus('Enter the pharmacy name and all first administrator credentials'); return; }
        setLoading(true);
        try {
            await apiRequest<Pharmacy>('/pharmacies', token, { method: 'POST', body: JSON.stringify(pharmacyForm) });
            setPharmacyForm({ name: '', hospital_name: '', licence_number: '', address: '', admin_username: '', admin_full_name: '', admin_email: '', admin_password: '' });
            await loadPharmacies(); setStatus('Pharmacy created and its administrator account is ready');
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not create pharmacy'); }
        finally { setLoading(false); }
    }

    async function disposeExpiredBatch(batch: Batch) {
        if (!token) return;
        const method = window.prompt('Collection route: supplier/company representative return OR licensed biomedical-waste collector', 'supplier/company representative return');
        if (!method) return;
        const pickup_contact = window.prompt('Collector/company contact name or phone:');
        if (!pickup_contact) return;
        try {
            await apiRequest<Batch>(`/batches/${batch.id}/collection-request`, token, { method: 'POST', body: JSON.stringify({ method, pickup_contact }) });
            setStatus(`${batch.batch_number} quarantined; collection request recorded`);
            await loadWorkspace(selectedMedicineId);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Disposal recording failed'); }
    }

    async function confirmCollection(batch: Batch) {
        if (!token) return;
        const handover_reference = window.prompt('Enter the signed return challan / biomedical-waste manifest number:');
        if (!handover_reference) return;
        try {
            await apiRequest<Batch>(`/batches/${batch.id}/confirm-collection`, token, { method: 'POST', body: JSON.stringify({ handover_reference }) });
            setStatus(`${batch.batch_number} collection confirmed; custody record closed`);
            await loadWorkspace(selectedMedicineId);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Collection confirmation failed'); }
    }

    async function emailSupplierForReturn(batch: Batch) {
        if (!token) return;
        try {
            const result = await apiRequest<{ detail: string }>(`/batches/${batch.id}/email-supplier-return`, token, { method: 'POST' });
            setStatus(result.detail);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Supplier return email failed'); }
    }

    async function emailSupplierForExpiry(batch: Batch) {
        if (!token) return;
        try {
            const result = await apiRequest<{ detail: string }>(`/batches/${batch.id}/email-expiry-reminder`, token, { method: 'POST' });
            setStatus(result.detail);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Supplier reminder email failed'); }
    }

    async function runExpiryScan() {
        if (!token) return;
        setExpiryScanTime(new Date().toISOString());
        await loadWorkspace(null);
        setStatus('Expiry scan completed; risk totals and alerts were refreshed');
    }

    function focusWasteSection(sectionId: string) {
        const section = document.getElementById(sectionId);
        if (!section) {
            setStatus('Open the Expiry & Waste page to access this register');
            return;
        }
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.setTimeout(() => {
            const field = section.querySelector<HTMLElement>('select, input, button');
            field?.focus({ preventScroll: true });
        }, 350);
    }

    async function saveEquipment() {
        if (!token || !equipmentForm.name.trim() || !equipmentForm.asset_number.trim()) { setStatus('Enter the equipment name and asset number'); return; }
        try {
            const created = await apiRequest<Equipment>('/waste/equipment', token, { method: 'POST', body: JSON.stringify({ ...equipmentForm, quantity: Number(equipmentForm.quantity), expiry_date: equipmentForm.expiry_date || null }) });
            setEquipment((previous) => [created, ...previous]);
            setEquipmentForm({ name: '', asset_number: '', equipment_type: 'Medical equipment', waste_category: 'General equipment', quantity: '1', unit: 'piece', expiry_date: '', condition: 'usable', location: 'Main Store' });
            setStatus('Medical equipment added to the waste register');
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Equipment save failed'); }
    }

    async function scheduleWastePickup() {
        if (!token) return;
        if (!pickupForm.vendor_name.trim()) { setStatus('Select a licensed vendor'); return; }
        if (!pickupForm.vendor_contact.trim()) { setStatus('Enter the vendor contact or licence details'); return; }
        if (!pickupForm.scheduled_date) { setStatus('Select a pickup date'); return; }
        if (!pickupForm.item_summary.trim() && !pickupForm.equipment_ids.length && !pickupForm.batch_ids.length) { setStatus('Select waste register items or enter the waste items and quantities'); return; }
        try {
            const created = await apiRequest<WastePickup>('/waste/pickups', token, { method: 'POST', body: JSON.stringify({ ...pickupForm, item_summary: pickupForm.item_summary.trim() || null }) });
            setWastePickups((previous) => [created, ...previous]);
            setEquipment((previous) => previous.map((item) => created.equipment_ids.includes(item.id) ? { ...item, waste_status: 'collection_scheduled' } : item));
            setDashboardData((previous) => previous ? {
                ...previous,
                batches: previous.batches.map((batch) => created.batch_ids.includes(batch.id) ? { ...batch, disposal_status: 'collection_requested', disposal_method: 'Licensed biomedical-waste collector' } : batch),
            } : previous);
            setPickupForm({ vendor_name: '', vendor_contact: '', scheduled_date: new Date().toISOString().slice(0, 10), waste_category: 'Expired medicines', item_summary: '', equipment_ids: [], batch_ids: [], notes: '' });
            setStatus(`${created.pickup_number} scheduled; manifest can be recorded after handover`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Pickup scheduling failed'); }
    }

    async function updateWastePickup(pickup: WastePickup, status: string) {
        if (!token) return;
        const reference = window.prompt(status === 'collected' ? 'Enter manifest / handover reference:' : 'Enter certificate of destruction reference:');
        if (!reference) return;
        try {
            const updated = await apiRequest<WastePickup>(`/waste/pickups/${pickup.id}`, token, { method: 'PUT', body: JSON.stringify({ status, ...(status === 'collected' ? { manifest_number: reference } : { certificate_reference: reference }) }) });
            setWastePickups((previous) => previous.map((item) => item.id === updated.id ? updated : item));
            if (status === 'collected') {
                setEquipment((previous) => previous.map((item) => updated.equipment_ids.includes(item.id) ? { ...item, waste_status: 'collected' } : item));
                setDashboardData((previous) => previous ? {
                    ...previous,
                    batches: previous.batches.map((batch) => updated.batch_ids.includes(batch.id) ? { ...batch, disposal_status: 'disposed', disposal_reference: updated.manifest_number, disposed_on: new Date().toISOString().slice(0, 10) } : batch),
                } : previous);
            }
            setStatus(`${updated.pickup_number} updated with compliance reference`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Waste record update failed'); }
    }

    async function scanProcurement() {
        if (!token) return;
        try {
            const created = await apiRequest<ProcurementRequest[]>('/procurement/scan', token, { method: 'POST' });
            setProcurementRequests((previous) => [...created, ...previous]);
            setStatus(created.length ? `${created.length} procurement request(s) created and emailed for review` : 'No new procurement actions are needed');
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Procurement scan failed'); }
    }

    async function sendProcurement(id: number) {
        if (!token) return;
        try {
            const updated = await apiRequest<ProcurementRequest>(`/procurement/requests/${id}/send`, token, { method: 'POST' });
            setProcurementRequests((previous) => previous.map((request) => request.id === id ? updated : request));
            setStatus(`${updated.request_number} sent to supplier; ${updated.invoice_number} generated`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Supplier order was not sent'); }
    }

    function renderProcurementRequest(request: ProcurementRequest) {
        return (
            <article className={`procurement-card ${request.status}`} key={request.id}>
                <div className="procurement-top"><div><span className="request-number">{request.request_number}</span><h3>{request.item_lines.map((line) => line.medicine_name).join(', ')}</h3><p>{request.trigger_summary}</p></div><span className={`procurement-status ${request.status}`}>{request.status === 'sent' ? 'Sent to supplier' : 'Awaiting approval'}</span></div>
                <div className="procurement-line"><span>{request.item_lines[0]?.quantity} units · {request.item_lines[0]?.reason}</span><strong>₹{request.estimated_total.toLocaleString()}</strong></div>
                <div className="procurement-footer"><span>Supplier: <strong>{request.supplier_name}</strong> · {request.supplier_email}</span>{request.status === 'sent' ? <span className="invoice-badge">{request.invoice_number} generated</span> : <button className="primary inline" onClick={() => sendProcurement(request.id)}>Approve & send order</button>}</div>
            </article>
        );
    }

    async function uploadMedicines() {
        if (!token || !importFile) { setStatus('Select a CSV file first'); return; }
        try {
            const body = new FormData(); body.append('file', importFile);
            const response = await fetch(`${API_BASE}/imports/medicines`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
            const result = await response.json() as { created?: number; updated?: number; skipped?: number; detail?: string };
            if (!response.ok) throw new Error(result.detail || 'Import failed');
            setImportFile(null);
            const refreshed = await loadWorkspace(selectedMedicineId);
            setStatus(refreshed
                ? `Import complete: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped`
                : `Import saved, but some views could not refresh. Use Refresh list to reload the workspace.`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Import failed'); }
    }

    async function refreshStockViews(): Promise<boolean> {
        return loadWorkspace(selectedMedicineId);
    }

    async function dispenseMedicine() {
        if (!token) return;
        try {
            const batch = await apiRequest<Batch>('/dispense', token, { method: 'POST', body: JSON.stringify({ lookup: dispenseLookup, quantity: Number(dispenseQuantity), department: dispenseDepartment, note: dispenseNote || null }) });
            setDispenseLookup(''); setDispenseQuantity('1'); setDispenseNote('');
            const refreshed = await refreshStockViews();
            setStatus(refreshed
                ? `Dispensed using FEFO batch ${batch.batch_number}; ${batch.available_quantity ?? batch.quantity} usable units remain across all batches`
                : `Dispense was recorded, but some views could not refresh. Use Refresh list to reload the workspace.`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Dispensing failed'); }
    }

    async function useDepartmentStock(item: DepartmentInventory) {
        if (!token || item.quantity <= 0) return;
        const quantity = window.prompt(`How many ${item.medicine_name} units were used in ${item.department}?`, '1');
        if (!quantity || !/^[1-9]\d*$/.test(quantity)) {
            setStatus('Enter a whole number greater than zero');
            return;
        }
        const requestedQuantity = Number(quantity);
        if (requestedQuantity > item.quantity) {
            setStatus(`Only ${item.quantity} units are available in ${item.department}`);
            return;
        }
        const note = window.prompt('Usage note (optional):', '') || null;
        try {
            await apiRequest<DepartmentInventory>('/department-inventory/use', token, {
                method: 'POST',
                body: JSON.stringify({
                    department: item.department,
                    medicine_id: item.medicine_id,
                    batch_number: item.batch_number,
                    quantity: requestedQuantity,
                    note,
                }),
            });
            setDepartmentInventory((previous) => previous
                .map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity - requestedQuantity, updated_at: new Date().toISOString() } : entry)
                .filter((entry) => entry.quantity > 0));
            const refreshed = await refreshStockViews();
            setStatus(refreshed
                ? `${requestedQuantity} ${item.medicine_name} units used in ${item.department}; stock updated`
                : `Department use was recorded, but some views could not refresh. Use Refresh list to reload the workspace.`);
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Department stock update failed');
        }
    }

    async function sellMedicine() {
        if (!token || !buyerName.trim()) { setStatus('Enter the buyer name before generating the bill'); return; }
        if (saleCart.length === 0) { setStatus('Add at least one medicine to the bill'); return; }
        try {
            const bill = await apiRequest<SaleInvoice>('/sales', token, { method: 'POST', body: JSON.stringify({ items: saleCart.map(({ lookup, quantity }) => ({ lookup, quantity })), buyer_name: buyerName, buyer_phone: buyerPhone || null, customer_id: saleCustomerId ? Number(saleCustomerId) : null }) });
            setLatestBill(bill);
            setSaleCart([]);
            setSaleLookup(''); setSelectedSaleBatchId(null); setSaleQuantity('1'); setSalePrice('0'); setBuyerName(''); setBuyerPhone(''); setSaleCustomerId('');
            const refreshed = await loadWorkspace(selectedMedicineId);
            setStatus(refreshed
                ? `Bill ${bill.invoice_number} generated`
                : `Bill ${bill.invoice_number} was generated, but some views could not refresh. Use Refresh list to reload the workspace.`);
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to complete the sale'); }
    }

    function clearSession() {
        setToken(null);
        setCurrentUser(null);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setDashboardData(null);
        packageScanRequestVersion.current += 1;
        setPackageScanRecords([]);
        setPackageScanRecordsError('');
        setPackageScanRecordsLoading(false);
        setSaleCart([]);
        setLatestBill(null);
        setBuyerName('');
        setBuyerPhone('');
        setSaleCustomerId('');
        setCustomers([]);
        setPrescriptions([]);
        setPayments([]);
        setSaleInvoices([]);
        setTaxProfile(null);
        setAccountingSummary(null);
        setStatus('Signed out');
    }

    async function saveMedicine() {
        if (!token) {
            return;
        }
        const name = medicineForm.name.trim();
        const sku = medicineForm.sku.trim();
        const category = medicineForm.category.trim();
        const unit = medicineForm.unit.trim();
        const missingFields = [
            ...(name.length < 2 ? ['name (at least 2 characters)'] : []),
            ...(!sku ? ['SKU'] : []),
            ...(category.length < 2 ? ['category (at least 2 characters)'] : []),
            ...(!unit ? ['unit'] : []),
        ];
        if (missingFields.length) {
            setStatus(`Enter a valid medicine ${missingFields.join(', ')} before saving.`);
            return;
        }
        const creating = editingMedicineId === null;
        const payload = {
            name,
            sku,
            category,
            unit,
            reorder_level: Number(medicineForm.reorder_level),
            ideal_stock: Number(medicineForm.ideal_stock),
            active: medicineForm.active,
            description: medicineForm.description || null,
        };
        try {
            let savedMedicine: Medicine;
            if (editingMedicineId) {
                savedMedicine = await apiRequest<Medicine>(`/medicines/${editingMedicineId}`, token, { method: 'PUT', body: JSON.stringify(payload) });
            } else {
                savedMedicine = await apiRequest<Medicine>('/medicines', token, { method: 'POST', body: JSON.stringify(payload) });
            }
            if (creating) {
                setDashboardData((previous) => {
                    if (!previous) {
                        return previous;
                    }
                    const { medicines, created } = upsertMedicineInList(previous.medicines, savedMedicine);
                    const countChange = created ? 1 : 0;
                    return {
                        ...previous,
                        medicines,
                        summary: { ...previous.summary, medicines: previous.summary.medicines + countChange },
                        insights: { ...previous.insights, total_medicines: previous.insights.total_medicines + countChange },
                    };
                });
            }
            setMedicineForm(emptyMedicineForm);
            setEditingMedicineId(null);
            if (creating) {
                setSelectedMedicineId(savedMedicine.id);
                setBatchForm((previous) => ({ ...previous, medicine_id: String(savedMedicine.id) }));
                navigate('batches');
                setStatus(`Medicine saved. Add a received batch for ${savedMedicine.name} to place stock in storage.`);
                void apiRequest<Activity[]>('/activity', token)
                    .then((activities) => {
                        setDashboardData((previous) => previous ? { ...previous, activities } : previous);
                    })
                    .catch((error) => {
                        setStatus(error instanceof Error
                            ? `Medicine saved, but recent activity could not refresh: ${error.message}`
                            : 'Medicine saved, but recent activity could not refresh');
                    });
            } else {
                const refreshed = await loadWorkspace(savedMedicine.id);
                setSelectedMedicineId(savedMedicine.id);
                setBatchForm((previous) => ({ ...previous, medicine_id: String(savedMedicine.id) }));
                navigate('batches');
                setStatus(refreshed
                    ? `Medicine saved. Add a received batch for ${savedMedicine.name} to place stock in storage.`
                    : `Medicine saved, but some views could not refresh. Use Refresh list before continuing.`);
            }
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Medicine save failed');
        }
    }

    async function deleteMedicine(id: number) {
        if (!token || !window.confirm('Delete this medicine and its batches?')) {
            return;
        }
        try {
            await apiRequest(`/medicines/${id}`, token, { method: 'DELETE' });
            if (selectedMedicineId === id) {
                setSelectedMedicineId(null);
            }
            const refreshed = await loadWorkspace();
            setStatus(refreshed ? 'Medicine deleted' : 'Medicine deleted, but some views could not refresh. Use Refresh list to reload the workspace.');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Medicine delete failed');
        }
    }

    async function saveBatch() {
        if (!token) {
            return;
        }
        const payload = {
            medicine_id: Number(batchForm.medicine_id),
            batch_number: batchForm.batch_number,
            supplier: batchForm.supplier,
            quantity: Number(batchForm.quantity),
            unit_price: Number(batchForm.unit_price),
            recovery_unit_price: Number(batchForm.recovery_unit_price),
            received_on: batchForm.received_on,
            expiry_date: batchForm.expiry_date,
            manufactured_on: batchForm.manufactured_on || null,
            detected_expiry_date: batchForm.detected_expiry_date || null,
            detected_expiry_text: batchForm.detected_expiry_text || null,
            package_size: batchForm.package_size || null,
            package_barcode: batchForm.package_barcode || null,
            location: batchForm.location,
        };
        if (!payload.medicine_id || !payload.batch_number.trim() || !payload.supplier.trim() || !payload.location) {
            setStatus('Medicine, batch number, supplier, quantity, and storage location are required');
            return;
        }
        if (payload.quantity < 0 || !Number.isInteger(payload.quantity)) {
            setStatus('Quantity must be a whole number zero or greater');
            return;
        }
        if (!editingBatchId && payload.quantity === 0) {
            setStatus('A received batch must contain at least one unit');
            return;
        }
        const receivedDate = new Date(payload.received_on);
        const expiryDate = new Date(payload.expiry_date);
        if (Number.isNaN(receivedDate.getTime()) || Number.isNaN(expiryDate.getTime()) || expiryDate <= receivedDate) {
            setStatus('Expiry date must be after the received date');
            return;
        }
        try {
            let savedBatch: Batch;
            if (editingBatchId) {
                savedBatch = await apiRequest<Batch>(`/batches/${editingBatchId}`, token, { method: 'PUT', body: JSON.stringify(payload) });
            } else {
                savedBatch = await apiRequest<Batch>('/batches', token, { method: 'POST', body: JSON.stringify(payload) });
            }
            setBatchForm(emptyBatchForm);
            setEditingBatchId(null);
            setSelectedMedicineId(savedBatch.medicine_id);
            const refreshed = await loadWorkspace(savedBatch.medicine_id);
            setStatus(refreshed
                ? `Batch ${savedBatch.batch_number} received in ${savedBatch.location}; stock, transactions, alerts, and reports are refreshed.`
                : `Batch ${savedBatch.batch_number} was saved, but some views could not refresh. Use Refresh list to reload the workspace.`);
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Batch save failed');
        }
    }

    async function savePackageScanRecord(record: {
        medicine_name: string | null;
        batch_number: string | null;
        expiry_date: string | null;
    }): Promise<void> {
        if (!token) {
            throw new Error('Sign in before saving a package scan record');
        }
        const savedRecord = await apiRequest<PackageScanRecord>('/vision/package-scans', token, {
            method: 'POST',
            body: JSON.stringify(record),
        });
        packageScanRequestVersion.current += 1;
        setPackageScanRecords((previous) => [savedRecord, ...previous]);
        setPackageScanRecordsError('');
        setPackageScanRecordsLoading(false);
        setStatus('Package scan saved separately. Inventory was not changed.');
    }

    function startBatchFromPackageScan(record: PackageScanRecord) {
        const matchedMedicine = record.medicine_name
            ? exactMedicineMatch(record.medicine_name, dashboardData?.medicines ?? [])
            : null;
        setEditingBatchId(null);
        setBatchForm({
            ...emptyBatchForm,
            medicine_id: matchedMedicine ? String(matchedMedicine.id) : '',
            batch_number: record.batch_number ?? '',
            expiry_date: record.expiry_date ?? emptyBatchForm.expiry_date,
        });
        if (matchedMedicine) {
            setSelectedMedicineId(matchedMedicine.id);
        }
        navigate('batches');

        const expiryWarning = record.expiry_date && record.expiry_date <= emptyBatchForm.received_on
            ? ' The scanned expiry is not after the default received date; review the dates before saving.'
            : '';
        setStatus(matchedMedicine
            ? `Stock draft opened for ${matchedMedicine.name}. Verify the scanned fields and enter supplier and quantity before saving.${expiryWarning}`
            : `Stock draft opened. Select the matching catalogue medicine and enter supplier and quantity before saving.${expiryWarning}`);
    }

    async function deleteBatch(id: number) {
        if (!token || !window.confirm('Delete this batch?')) {
            return;
        }
        try {
            await apiRequest(`/batches/${id}`, token, { method: 'DELETE' });
            const refreshed = await loadWorkspace(selectedMedicineId);
            setStatus(refreshed ? 'Batch deleted' : 'Batch deleted, but some views could not refresh. Use Refresh list to reload the workspace.');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Batch delete failed');
        }
    }

    function startMedicineEdit(medicine: Medicine) {
        setActiveTab('medicines');
        setEditingMedicineId(medicine.id);
        setMedicineForm({
            id: medicine.id,
            name: medicine.name,
            sku: medicine.sku,
            category: medicine.category,
            unit: medicine.unit,
            reorder_level: String(medicine.reorder_level),
            ideal_stock: String(medicine.ideal_stock),
            active: medicine.active,
            description: medicine.description ?? '',
        });
    }

    function startBatchEdit(batch: Batch) {
        navigate('batches');
        setEditingBatchId(batch.id);
        setBatchForm({
            id: batch.id,
            medicine_id: String(batch.medicine_id),
            batch_number: batch.batch_number,
            supplier: batch.supplier,
            quantity: String(batch.quantity),
            unit_price: String(batch.unit_price),
            received_on: batch.received_on,
            expiry_date: batch.expiry_date,
            manufactured_on: batch.manufactured_on ?? '',
            detected_expiry_date: batch.detected_expiry_date ?? '',
            detected_expiry_text: batch.detected_expiry_text ?? '',
            package_size: batch.package_size ?? '',
            package_barcode: batch.package_barcode ?? '',
            location: batch.location,
            recovery_unit_price: String(batch.recovery_unit_price),
        });
    }

    const medicineById = new Map((dashboardData?.medicines ?? []).map((medicine) => [medicine.id, medicine]));
    const availableUnitsByMedicine = new Map((dashboardData?.medicines ?? []).map((medicine) => [
        medicine.id,
        medicine.active
            ? (dashboardData?.batches ?? [])
                .filter((batch) => batch.medicine_id === medicine.id
                    && batch.disposal_status === 'active'
                    && new Date(`${batch.expiry_date}T00:00:00`) >= new Date(new Date().toDateString()))
                .reduce((total, batch) => total + batch.quantity, 0)
            : 0,
    ]));
    const availableDepartmentUnitsByMedicine = new Map((dashboardData?.medicines ?? []).map((medicine) => [
        medicine.id,
        medicine.active
            ? departmentInventory
                .filter((entry) => entry.medicine_id === medicine.id)
                .filter((entry) => {
                    const batch = (dashboardData?.batches ?? []).find((item) => item.medicine_id === entry.medicine_id && item.batch_number === entry.batch_number);
                    return batch?.disposal_status === 'active' && new Date(`${batch.expiry_date}T00:00:00`) >= new Date(new Date().toDateString());
                })
                .reduce((total, entry) => total + entry.quantity, 0)
            : 0,
    ]));
    const availableSaleBatches = (dashboardData?.batches ?? [])
        .filter((batch) => batch.quantity > 0 && batch.disposal_status === 'active' && medicineById.get(batch.medicine_id)?.active === true && new Date(`${batch.expiry_date}T00:00:00`) >= new Date(new Date().toDateString()))
        .slice()
        .sort((left, right) => new Date(left.expiry_date).getTime() - new Date(right.expiry_date).getTime());
    const filteredMedicines = filterMedicinesByQuery(dashboardData?.medicines ?? [], medicineSearch);
    const dashboardMedicines = filterMedicinesByQuery(dashboardData?.medicines ?? [], dashboardMedicineSearch);
    const filteredBatches = (dashboardData?.batches ?? []).filter((batch) => {
        const query = batchSearch.trim().toLowerCase();
        return !query || `${batch.medicine_name ?? ''} ${batch.batch_number} ${batch.supplier} ${batch.location} ${batch.expiry_date} ${batch.detected_expiry_date ?? ''} ${batch.detected_expiry_text ?? ''}`.toLowerCase().includes(query);
    });
    const transactionTypes = ['All', ...Array.from(new Set(transactions.map((transaction) => transaction.transaction_type)))];
    const filteredTransactions = transactions.filter((transaction) => {
        const query = transactionSearch.trim().toLowerCase();
        const matchesType = transactionType === 'All' || transaction.transaction_type === transactionType;
        const matchesSearch = !query || `${transaction.medicine_name ?? ''} ${transaction.reference} ${transaction.department ?? ''} ${transaction.note ?? ''}`.toLowerCase().includes(query);
        return matchesType && matchesSearch;
    });
    const billHistory = splitSaleInvoicesByDay(saleInvoices);
    const departmentSummaries = departments.map((department) => {
        const stock = departmentInventory.filter((item) => item.department === department.name);
        const readyStock = stock.filter((item) => {
            const batch = dashboardData?.batches.find((entry) => entry.medicine_id === item.medicine_id && entry.batch_number === item.batch_number);
            return batch?.disposal_status === 'active' && new Date(`${batch.expiry_date}T00:00:00`) >= new Date(new Date().toDateString());
        });
        return {
            ...department,
            stock,
            medicineCount: new Set(readyStock.map((item) => item.medicine_id)).size,
            totalQuantity: readyStock.reduce((total, item) => total + item.quantity, 0),
        };
    });
    const selectedDepartmentSummary = departmentSummaries.find((department) => department.name === selectedDepartment) ?? departmentSummaries[0];
    const expiryRows = (dashboardData?.batches ?? []).map((batch) => {
        const departmentQuantity = departmentInventory
            .filter((entry) => entry.medicine_id === batch.medicine_id && entry.batch_number === batch.batch_number)
            .reduce((total, entry) => total + entry.quantity, 0);
        const batchAtAllLocations = { ...batch, quantity: batch.quantity + departmentQuantity };
        return { batch: batchAtAllLocations, info: getExpirySnapshot(batch.expiry_date, batch.disposal_status) };
    });
    const expiryFilteredRows = expiryRows.filter(({ batch, info }) => {
        const query = expirySearch.trim().toLowerCase();
        const matchesSearch = !query || `${batch.medicine_name ?? ''} ${batch.batch_number} ${batch.supplier} ${batch.location}`.toLowerCase().includes(query);
        const matchesFilter = expiryFilter === 'all' || info.expiryBand === expiryFilter;
        return matchesSearch && matchesFilter;
    });
    const linkedPickupEquipmentIds = new Set(wastePickups.flatMap((pickup) => pickup.equipment_ids ?? []));
    const linkedPickupBatchIds = new Set(wastePickups.flatMap((pickup) => pickup.batch_ids ?? []));
    const collectibleEquipment = equipment.filter((item) => !['collection_scheduled', 'collected'].includes(item.waste_status) && !linkedPickupEquipmentIds.has(item.id));
    const collectibleBatches = expiryRows
        .filter(({ batch }) => batch.expiry_date <= new Date().toISOString().slice(0, 10) && batch.disposal_status !== 'disposed' && !linkedPickupBatchIds.has(batch.id))
        .map(({ batch }) => batch);
    const expiryAtRisk = expiryRows.filter(({ info }) => info.daysLeft <= 90 && info.daysLeft >= 0);
    const expiredRows = expiryRows.filter(({ info }) => info.daysLeft < 0);
    const expiryRiskQuantity = expiryAtRisk.reduce((total, { batch }) => total + batch.quantity, 0);
    const expiryRiskValue = expiryAtRisk.reduce((total, { batch }) => total + batch.quantity * batch.unit_price, 0);

    const saleBatchIndex = new Map(availableSaleBatches.map((batch) => [batch.id, batch]));
    const selectedSaleBatch = saleBatchIndex.get(selectedSaleBatchId ?? -1) ?? availableSaleBatches.find((batch) => batch.batch_number === saleLookup) ?? null;

    const saleMedicineCards = Array.from(
        availableSaleBatches.reduce((grouped, batch) => {
            const current = grouped.get(batch.medicine_id);
            const medicine = medicineById.get(batch.medicine_id);
            if (!current) {
                grouped.set(batch.medicine_id, { medicineName: batch.medicine_name ?? medicine?.name ?? 'Unknown medicine', medicineSku: medicine?.sku ?? '', batches: [batch] });
                return grouped;
            }
            current.batches.push(batch);
            return grouped;
        }, new Map<number, { medicineName: string; medicineSku: string; batches: Batch[] }>()),
    )
        .map(([medicineId, entry]) => {
            const orderedBatches = entry.batches.slice().sort((left, right) => new Date(left.expiry_date).getTime() - new Date(right.expiry_date).getTime());
            const nextBatch = orderedBatches[0];
            return {
                medicineId,
                medicineName: entry.medicineName,
                medicineSku: entry.medicineSku,
                batchCount: orderedBatches.length,
                availableQuantity: orderedBatches.reduce((total, batch) => total + batch.quantity, 0),
                nextBatch,
            };
        })
        .filter((entry) => {
            const query = saleSearch.trim().toLowerCase();
            if (!query) {
                return true;
            }
            return `${entry.medicineName} ${entry.medicineSku} ${entry.nextBatch.batch_number} ${entry.nextBatch.supplier}`.toLowerCase().includes(query);
        })
        .sort((left, right) => left.medicineName.localeCompare(right.medicineName));

    const fefoQueue = (dashboardData?.batches ?? [])
        .filter((batch) => batch.quantity > 0 && batch.disposal_status === 'active' && medicineById.get(batch.medicine_id)?.active === true && new Date(`${batch.expiry_date}T00:00:00`) >= new Date(new Date().toDateString()))
        .slice()
        .sort((left, right) => new Date(left.expiry_date).getTime() - new Date(right.expiry_date).getTime());
    const filteredFefoQueue = fefoQueue.filter((batch) => {
        const query = fefoSearch.trim().toLowerCase();
        return !query || `${batch.medicine_name ?? ''} ${batch.batch_number} ${batch.medicine_id} ${batch.expiry_date}`.toLowerCase().includes(query);
    });

    function selectSaleBatch(batch: Batch) {
        setSelectedSaleBatchId(batch.id);
        setSaleLookup(medicineById.get(batch.medicine_id)?.sku ?? batch.batch_number);
        setSalePrice(String(batch.unit_price));
        setStatus(`${batch.medicine_name} selected from batch ${batch.batch_number}`);
    }

    function selectSaleMedicine(medicineId: number) {
        const medicineEntry = saleMedicineCards.find((entry) => entry.medicineId === medicineId);
        if (!medicineEntry) {
            return;
        }
        setSelectedSaleBatchId(medicineEntry.nextBatch.id);
        setSaleLookup(medicineEntry.medicineSku || medicineEntry.nextBatch.batch_number);
        setSalePrice(String(medicineEntry.nextBatch.unit_price));
        setStatus(`${medicineEntry.medicineName} selected; FEFO will consume earliest valid batches`);
    }

    function addSaleToCart() {
        if (!selectedSaleBatch || !saleLookup.trim()) {
            setStatus('Select an available medicine before adding it to the bill');
            return;
        }
        const quantity = Number(saleQuantity);
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
            setStatus('Enter a whole-number quantity greater than zero');
            return;
        }
        const medicine = medicineById.get(selectedSaleBatch.medicine_id);
        const availableQuantity = availableSaleBatches
            .filter((batch) => batch.medicine_id === selectedSaleBatch.medicine_id)
            .reduce((total, batch) => total + batch.quantity, 0);
        const existing = saleCart.find((line) => line.medicine_id === selectedSaleBatch.medicine_id);
        const combinedQuantity = quantity + (existing?.quantity ?? 0);
        if (combinedQuantity > availableQuantity) {
            setStatus(`Only ${availableQuantity} units of ${selectedSaleBatch.medicine_name} are available`);
            return;
        }
        const line: SaleCartLine = {
            medicine_id: selectedSaleBatch.medicine_id,
            lookup: medicine?.sku ?? selectedSaleBatch.batch_number,
            medicine_name: selectedSaleBatch.medicine_name ?? medicine?.name ?? 'Unknown medicine',
            sku: medicine?.sku ?? '',
            quantity: combinedQuantity,
            unit_price: selectedSaleBatch.unit_price,
            available_quantity: availableQuantity,
        };
        setSaleCart((previous) => existing
            ? previous.map((entry) => entry.medicine_id === line.medicine_id ? line : entry)
            : [...previous, line]);
        setSaleQuantity('1');
        setStatus(`${line.medicine_name} added to bill`);
    }

    const canEdit = currentUser?.role === 'admin' || currentUser?.role === 'pharmacist';
    const visiblePages: { page: Page; label: string; icon: string; roles: string[] }[] = [
        { page: 'finance', label: 'Sales & purchases', icon: '₹', roles: ['admin', 'pharmacist'] },
        { page: 'business', label: 'GST, patients & CRM', icon: '✦', roles: ['admin', 'pharmacist'] },
        { page: 'expiry', label: t.expiry, icon: '!', roles: ['admin', 'pharmacist'] },
        { page: 'welcome', label: t.workspace, icon: '⌂', roles: ['admin', 'pharmacist'] },
        { page: 'dashboard', label: t.dashboard, icon: '◫', roles: ['admin', 'pharmacist'] },
        { page: 'medicines', label: t.medicines, icon: '✚', roles: ['admin', 'pharmacist'] },
        { page: 'batches', label: t.batches, icon: '▣', roles: ['admin', 'pharmacist'] },
        { page: 'camera', label: t.camera, icon: '◉', roles: ['admin', 'pharmacist'] },
        { page: 'scans', label: t.scans, icon: '▧', roles: ['admin', 'pharmacist'] },
        { page: 'dispense', label: t.dispense, icon: '↗', roles: ['admin', 'pharmacist'] },
        { page: 'sales', label: 'Sales & Billing', icon: '₹', roles: ['admin', 'pharmacist'] },
        { page: 'import', label: t.import, icon: '⇧', roles: ['admin', 'pharmacist'] },
        { page: 'suppliers', label: t.suppliers, icon: '♧', roles: ['admin', 'pharmacist'] },
        { page: 'transactions', label: t.transactions, icon: '↻', roles: ['admin', 'pharmacist'] },
        { page: 'departments', label: 'Department Stock', icon: '⌁', roles: ['admin', 'pharmacist'] },
        { page: 'reference', label: 'Storage map', icon: '◌', roles: ['admin', 'pharmacist'] },
        { page: 'users', label: t.users, icon: '♙', roles: ['admin'] },
        { page: 'procurement', label: 'Procurement', icon: '✉', roles: ['admin'] },
        { page: 'audit', label: 'Audit log', icon: '⌁', roles: ['admin'] },
        { page: 'reports', label: t.reports, icon: '▤', roles: ['admin', 'pharmacist'] },
    ];

    useEffect(() => {
        if (currentUser && !visiblePages.some((item) => item.page === activeTab && item.roles.includes(currentUser.role))) {
            navigate('welcome');
        }
    }, [activeTab, currentUser?.role]);

    const { awaitingApproval: requestsAwaitingApproval, sent: sentProcurementRequests } = splitProcurementRequests(procurementRequests);

    if (!token || !currentUser) {
        return (
            <div className="shell login-shell">
                <aside className="hero-panel login-hero">
                    <section className="login-copy">
                        <div className="brand"><span className="brand-mark">+</span><span>ArogyaMitra<small>HEALTH SYSTEMS</small></span></div>
                        <div className="badge">SMART PHARMACY PLATFORM</div>
                        <h1>Medicine operations, made reassuringly simple.</h1>
                        <p>One calm place to protect medicine availability, reduce expiry risk, and keep every ward moving.</p>
                        <div className="login-benefits"><span><b>●</b> Batch-level safety</span><span><b>●</b> FEFO dispensing</span><span><b>●</b> Live stock visibility</span></div>
                    </section>

                    <div className="login-card">
                        <div className="login-card-heading"><span className="section-title">Welcome back</span><h2>Sign in to your workspace</h2><p>Choose a demo role or enter your account details.</p></div>
                        <div className="preset-row">
                            {rolePresets.map((preset) => (
                                <button key={preset.username} className={authUsername === preset.username ? 'preset active' : 'preset'} onClick={() => { setAuthUsername(preset.username); setAuthPassword(preset.password); }}>{preset.label}</button>
                            ))}
                        </div>
                        <label>Username<input value={authUsername} onChange={(event) => setAuthUsername(event.target.value)} /></label>
                        <label>Password<input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} /></label>
                        <button className="primary" onClick={handleLogin} disabled={loading}>{loading ? 'Signing in...' : 'Sign in securely →'}</button>
                        <div className="login-help">Demo access only · Your role controls what you can see.</div>
                    </div>
                </aside>

                <main className="content empty-state">
                    <div className="topbar">
                        <div>
                            <div className="eyebrow">Access required</div>
                            <h2>Sign in to manage medicines, batches, and reports</h2>
                        </div>
                        <div className="status-chip">{status}</div>
                    </div>
                </main>
            </div>
        );
    }

    if (currentUser.role === 'platform_admin') {
        return <div className="shell"><aside className="hero-panel sticky-panel"><div className="brand"><span className="brand-mark">+</span><span>ArogyaMitra<small>HEALTH SYSTEMS</small></span></div><div className="badge">PLATFORM ADMIN</div><h1>Central administration</h1><p>Manage organisations, pharmacy accounts, passwords, and access without touching the database.</p><button className="logout-button" onClick={clearSession}>Sign out</button></aside><main className="content"><header className="topbar"><div><div className="eyebrow">Platform controls</div><h2>Pharmacy operations centre</h2></div><div className="status-chip">{status}</div></header><section className="workspace-grid"><div className="panel"><div className="section-title">Create workspace</div><FormGrid><Field label="Pharmacy name" value={pharmacyForm.name} onChange={(value) => setPharmacyForm(p => ({ ...p, name: value }))} /><Field label="Hospital name" value={pharmacyForm.hospital_name} onChange={(value) => setPharmacyForm(p => ({ ...p, hospital_name: value }))} /><Field label="Licence number" value={pharmacyForm.licence_number} onChange={(value) => setPharmacyForm(p => ({ ...p, licence_number: value }))} /><Field label="Address" value={pharmacyForm.address} onChange={(value) => setPharmacyForm(p => ({ ...p, address: value }))} /><Field label="Admin full name" value={pharmacyForm.admin_full_name} onChange={(value) => setPharmacyForm(p => ({ ...p, admin_full_name: value }))} /><Field label="Admin username" value={pharmacyForm.admin_username} onChange={(value) => setPharmacyForm(p => ({ ...p, admin_username: value }))} /><Field label="Admin email" value={pharmacyForm.admin_email} onChange={(value) => setPharmacyForm(p => ({ ...p, admin_email: value }))} type="email" /><Field label="Temporary password" value={pharmacyForm.admin_password} onChange={(value) => setPharmacyForm(p => ({ ...p, admin_password: value }))} type="password" /></FormGrid><button className="primary inline" onClick={createPharmacy} disabled={loading}>{loading ? 'Creating workspace…' : 'Create pharmacy workspace'}</button></div><div className="panel"><div className="section-title">Organisation details</div><select className="field-control" value={platformPharmacyForm.id} onChange={(event) => { const selected = pharmacies.find(item => item.id === Number(event.target.value)); if (selected) setPlatformPharmacyForm({ id: selected.id, name: selected.name, hospital_name: selected.hospital_name || '', licence_number: selected.licence_number || '', address: selected.address || '', country: selected.country || '' }); }}><option value={0}>Select pharmacy</option>{pharmacies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{platformPharmacyForm.id > 0 && <><FormGrid><Field label="Name" value={platformPharmacyForm.name} onChange={(value) => setPlatformPharmacyForm(p => ({ ...p, name: value }))} /><Field label="Hospital" value={platformPharmacyForm.hospital_name} onChange={(value) => setPlatformPharmacyForm(p => ({ ...p, hospital_name: value }))} /><Field label="Licence" value={platformPharmacyForm.licence_number} onChange={(value) => setPlatformPharmacyForm(p => ({ ...p, licence_number: value }))} /><Field label="Address" value={platformPharmacyForm.address} onChange={(value) => setPlatformPharmacyForm(p => ({ ...p, address: value }))} /></FormGrid><button className="primary inline" onClick={updatePlatformPharmacy}>Save organisation details</button></>}</div></section><section className="panel"><div className="section-title">Pharmacy accounts</div><table className="data-table"><thead><tr><th>Username</th><th>Pharmacy</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{platformUsers.map(user => <tr key={user.id}><td>{user.username}<br /><span className="muted">{user.full_name}</span></td><td>{pharmacies.find(item => item.id === user.pharmacy_id)?.name || '-'}</td><td>{user.role}</td><td>{user.active ? 'Active' : 'Suspended'}</td><td><button className="secondary-button" onClick={() => updatePlatformUser(user, { active: !user.active })}>{user.active ? 'Suspend' : 'Reactivate'}</button>{user.active && <button className="secondary-button" onClick={() => resetPlatformUserPassword(user)}>Reset password</button>}</td></tr>)}</tbody></table></section></main></div>;
    }

    return (
        <div className="shell">
            <aside className="hero-panel sticky-panel">
                <div className="brand"><span className="brand-mark">+</span><span>ArogyaMitra<small>HEALTH SYSTEMS</small></span></div>
                <div className="badge">LIVE OPERATIONS</div>
                <h1>Pharmacy Operations</h1>
                <p>
                    Track batch-level stock, catch near-expiry medicines early, and use forecast-driven reorder recommendations to keep critical drugs available.
                </p>

                <div className="nav-stack">
                    {visiblePages.filter((item) => item.roles.includes(currentUser.role)).map((item) => <button key={item.page} className={activeTab === item.page ? 'nav-pill active' : 'nav-pill'} onClick={() => navigate(item.page)}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}
                </div>

                <div className="muted">{status}</div>
            </aside>

            <main className="content">
                <header className="topbar">
                    <div>
                        <div className="eyebrow">{t.control}</div>
                        <h2>{activeTab === 'welcome' ? `Good to see you, ${currentUser.full_name.split(' ')[0]}` : t[activeTab as keyof typeof t] ?? 'Workspace'}</h2>
                    </div>
                    <div className="top-actions">
                        <label className="language-picker">{t.language}<select value={language} onChange={(event) => setLanguage(event.target.value as 'en' | 'hi' | 'bn')}><option value="en">English</option><option value="hi">हिन्दी</option><option value="bn">বাংলা</option></select></label>
                        <div className="account-chip"><span>{currentUser.full_name}</span><small>{currentUser.role === 'pharmacist' ? 'Pharmacy Officer' : 'Pharmacy Administrator'}</small></div>
                        <button className="logout-button" onClick={clearSession}>{t.signOut}</button>
                        <div className="status-chip">{loading ? 'Loading...' : dashboardData?.summary.forecast_signal ?? 'Ready'}</div>
                    </div>
                </header>

                {activeTab === 'welcome' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="panel welcome-panel">
                            <div className="section-title">Your workspace</div>
                            <h2>Everything your pharmacy needs, in one view.</h2>
                            <p className="lead">You are signed in as a <strong>{displayRole(currentUser.role)}</strong>. This system keeps hospital medicines available, safe to use, and traceable from supplier to ward.</p>
                            <div className="role-grid">
                                <ActionCard title="Today's operations" description={currentUser.role === 'admin' ? 'Maintain team access, catalogue controls, reports, and operational oversight.' : currentUser.role === 'pharmacist' ? 'Receive stock, manage batches, issue medicines using FEFO, and act on expiry alerts.' : 'Review stock availability, expiry risk, forecasts, and operational reports.'} action="Open dashboard" onClick={() => navigate('dashboard')} />
                                {currentUser.role !== 'viewer' && <ActionCard title="Medicine safety" description="Review batch records, storage locations, expiry dates, and alert priorities." action="Review batches" onClick={() => navigate('batches')} />}
                                {currentUser.role === 'admin' && <ActionCard title="Supply continuity" description="Review automated supplier requests and approve only the orders that are needed." action="Open procurement" onClick={() => navigate('procurement')} />}
                                {currentUser.role === 'viewer' && <ActionCard title="Read-only overview" description="Your view is limited to high-level medicine safety and availability signals." action="View dashboard" onClick={() => navigate('dashboard')} />}
                            </div>
                            <div className="action-row"><button className="primary inline" onClick={() => navigate('dashboard')}>Open operations dashboard <span>→</span></button>{canEdit && <button className="secondary inline" onClick={() => navigate('dispense')}>Start dispensing</button>}</div>
                        </div>
                        {canEdit && <div className="panel">
                            <div className="panel-header">
                                <div><div className="section-title">Recent activity</div><h3>Latest workspace updates</h3></div>
                                <button className="secondary inline" onClick={() => loadWorkspace(selectedMedicineId)}>Refresh list</button>
                            </div>
                            <div className="activity-list">
                                {dashboardData.activities.slice(0, 8).map((item) => (
                                    <div className="activity-row" key={item.id}>
                                        <span className={`activity-dot ${item.action.endsWith('deleted') ? 'deleted' : ''}`} />
                                        <div><strong>{item.description}</strong><small>{new Date(item.action_time).toLocaleString()} · {item.action.replaceAll('_', ' ')}</small></div>
                                    </div>
                                ))}
                                {!dashboardData.activities.length && <div className="empty-state">No recent activity yet. Saved medicines, received batches, orders, and other updates will appear here.</div>}
                            </div>
                        </div>}
                    </section>
                )}

                {activeTab === 'camera' && (
                    <InventoryCamera
                        apiBase={API_BASE}
                        token={token}
                        medicines={dashboardData?.medicines ?? []}
                        batches={dashboardData?.batches ?? []}
                        onInventoryUpdated={(medicineId) => loadWorkspace(medicineId)}
                    />
                )}

                {activeTab === 'scans' && dashboardData && token && canEdit && (
                    <section className="workspace-grid single-column">
                        <BatchPackageScanner
                            apiBase={API_BASE}
                            token={token}
                            medicines={dashboardData.medicines}
                            onSave={savePackageScanRecord}
                        />
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Saved package scans</div>
                                    <h3>Separate from inventory</h3>
                                    <p className="muted">Only the reviewed medicine name, batch number, and expiry date are stored here. These records do not create or update inventory batches.</p>
                                </div>
                                <button
                                    className="secondary inline"
                                    onClick={() => setPackageScanRefreshKey((previous) => previous + 1)}
                                    disabled={packageScanRecordsLoading}
                                >
                                    {packageScanRecordsLoading ? 'Refreshing…' : 'Refresh'}
                                </button>
                            </div>
                            {packageScanRecordsError && <p className="camera-error" role="alert">{packageScanRecordsError}</p>}
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Medicine name</th>
                                        <th>Batch number</th>
                                        <th>Expiry date</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {packageScanRecords.map((record) => (
                                        <tr key={record.id}>
                                            <td>{record.medicine_name || 'Not recorded'}</td>
                                            <td>{record.batch_number || 'Not recorded'}</td>
                                            <td>{record.expiry_date || 'Not recorded'}</td>
                                            <td>
                                                <button className="secondary inline" onClick={() => startBatchFromPackageScan(record)}>
                                                    Create stock draft
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {!packageScanRecordsLoading && !packageScanRecordsError && !packageScanRecords.length && (
                                        <tr><td colSpan={4}>No package scans saved yet.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {activeTab === 'dashboard' && dashboardData && (
                    <>
                        <section className="stats-grid">
                            {currentUser.role === 'viewer' ? <>
                                <StatCard label="Critical stock alerts" value={dashboardData.summary.low_stock_items} tone="red" />
                                <StatCard label="Near-expiry alerts" value={dashboardData.summary.near_expiry_batches} tone="gold" />
                                <StatCard label="Safety status" value={dashboardData.summary.forecast_signal === 'Stable' ? 'Clear' : 'Review'} tone="teal" />
                            </> : <>
                                <StatCard label="Medicines" value={dashboardData.summary.medicines} tone="blue" />
                                <StatCard label="Batches" value={dashboardData.summary.batches} tone="gold" />
                                <StatCard label="Total units" value={dashboardData.summary.total_units} tone="teal" />
                                <StatCard label="Near-expiry batches" value={dashboardData.summary.near_expiry_batches} tone="red" />
                            </>}
                        </section>

                        {currentUser.role !== 'viewer' && <section className="stats-grid compact-grid">
                            <StatCard label="Suppliers" value={dashboardData.insights.total_suppliers} tone="blue" />
                            <StatCard label="Departments" value={dashboardData.insights.total_departments} tone="gold" />
                            <StatCard label="Transactions" value={dashboardData.insights.total_transactions} tone="teal" />
                            <StatCard label="Purchase orders" value={dashboardData.insights.total_purchase_orders} tone="red" />
                        </section>}

                        <section className={currentUser.role === 'viewer' ? 'layout-grid single-dashboard-panel' : 'layout-grid'}>
                            {currentUser.role !== 'viewer' && <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Forecast</div>
                                        <h3>{dashboardData.forecast?.medicine_name ?? 'Select a medicine'}</h3>
                                    </div>
                                    <div className="recommendation">Reorder {dashboardData.forecast?.recommendation ?? 0}</div>
                                </div>
                                <div className="chart-wrap">
                                    <Line data={forecastChartData} />
                                </div>
                                <div className="forecast-copy">
                                    Recent daily average: {dashboardData.forecast?.recent_daily_avg.toFixed(1) ?? '0.0'} units. Predictions shown for 30, 60, and 90 days.
                                </div>
                            </div>}

                            {currentUser.role === 'viewer' ? <div className="panel restricted-overview">
                                <div className="section-title">Restricted safety view</div>
                                <h3>Hospital operational details are protected</h3>
                                <p className="muted">This account can view only high-level safety signals. Medicine records, supplier details, storage locations, ward activity, and order information are not available to this role.</p>
                            </div> : <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Medicines</div>
                                        <h3>Catalogue and usable stock</h3>
                                    </div>
                                </div>
                                <div className="list-box">
                                    <div className="table-toolbar">
                                        <input
                                            type="search"
                                            aria-label="Search dashboard medicines"
                                            placeholder="Search name, SKU, category, or description..."
                                            value={dashboardMedicineSearch}
                                            onChange={(event) => setDashboardMedicineSearch(event.target.value)}
                                        />
                                        {dashboardMedicineSearch && (
                                            <button className="secondary inline" onClick={() => setDashboardMedicineSearch('')}>Clear</button>
                                        )}
                                        <small>{dashboardMedicines.length} of {dashboardData.medicines.length} medicines</small>
                                    </div>
                                    {dashboardMedicines.map((medicine) => (
                                        <button
                                            key={medicine.id}
                                            className={medicine.id === selectedMedicineId ? 'medicine-row active' : 'medicine-row'}
                                            onClick={() => setSelectedMedicineId(medicine.id)}
                                        >
                                            <span>
                                                <strong>{medicine.name}</strong>
                                                <small>{medicine.category} · SKU {medicine.sku}{medicine.active ? '' : ' · Inactive'}</small>
                                            </span>
                                            <span>
                                                <strong>{(availableUnitsByMedicine.get(medicine.id) ?? 0) + (availableDepartmentUnitsByMedicine.get(medicine.id) ?? 0)} {medicine.unit} total</strong>
                                                <small>{medicine.reorder_level} reorder · {availableUnitsByMedicine.get(medicine.id) ?? 0} pharmacy / {availableDepartmentUnitsByMedicine.get(medicine.id) ?? 0} department</small>
                                            </span>
                                        </button>
                                    ))}
                                    {!dashboardMedicines.length && (
                                        <div className="empty-state">No medicines match “{dashboardMedicineSearch}”. Try another name, SKU, or category.</div>
                                    )}
                                </div>
                            </div>}
                        </section>

                        {currentUser.role !== 'viewer' && <section className="layout-grid bottom-grid">
                            <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Alerts</div>
                                        <h3>Near-expiry and low-stock watchlist</h3>
                                    </div>
                                </div>
                                <div className="alert-list">
                                    {dashboardData.alerts.map((alert) => (
                                        <article key={alert.id} className={`alert-card ${alert.severity}`}>
                                            <div>
                                                <strong>{alert.medicine_name}</strong>
                                                <p>{alert.message}</p>
                                            </div>
                                            <div className="alert-meta">
                                                <span>{alert.alert_type.replace('_', ' ')}</span>
                                                <span>{alert.due_on ?? 'stock'}</span>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </div>

                            <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Operations</div>
                                        <h3>Role-based portal</h3>
                                    </div>
                                </div>
                                <div className="role-cards">
                                    <RoleCard title="Admin" description="Full inventory, user, and reporting access." />
                                    <RoleCard title="Pharmacist" description="Manage batches, alerts, and reorder workflows." />
                                    <RoleCard title="Viewer" description="Read-only dashboard for supervisors and auditors." />
                                </div>
                                <div className="footer-note">Export endpoints: inventory CSV, alerts CSV, and alerts PDF are available from the backend.</div>
                            </div>
                        </section>}

                        {currentUser.role !== 'viewer' && <section className="layout-grid">
                            <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Reference</div>
                                        <h3>Categories and storage zones</h3>
                                    </div>
                                </div>
                                <div className="tag-cloud">
                                    {dashboardData.categories.slice(0, 12).map((category) => (
                                        <span key={category.id} className="tag">{category.name}</span>
                                    ))}
                                </div>
                                <div className="reference-list">
                                    {dashboardData.locations.map((location) => (
                                        <div key={location.id} className="reference-row">
                                            <strong>{location.code}</strong>
                                            <span>{location.name}</span>
                                            <small>{location.temperature_zone}</small>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Hospital units</div>
                                        <h3>Departments and order pipeline</h3>
                                    </div>
                                </div>
                                <div className="reference-list">
                                    {dashboardData.departments.map((department) => (
                                        <div key={department.id} className="reference-row">
                                            <strong>{department.name}</strong>
                                            <span>Floor {department.floor}</span>
                                            <small>Ext {department.contact_extension}</small>
                                        </div>
                                    ))}
                                </div>
                                <div className="reference-list">
                                    {dashboardData.purchaseOrders.map((order) => (
                                        <div key={order.id} className="reference-row">
                                            <strong>{order.po_number}</strong>
                                            <span>{order.supplier_name}</span>
                                            <small>₹{order.total_amount.toLocaleString()} · {order.status}</small>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>}
                    </>
                )}

                {activeTab === 'medicines' && dashboardData && (
                    <section className="workspace-grid">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Medicine CRUD</div>
                                    <h3>{editingMedicineId ? 'Edit medicine' : 'Create medicine'}</h3>
                                    {!editingMedicineId && <p className="muted">A medicine is the catalogue item (name, SKU, and unit). To make it available in stock, receive one or more batches on the Batches page.</p>}
                                </div>
                                <div className="recommendation">{canEdit ? 'Editable' : 'Read only'}</div>
                            </div>
                            <FormGrid>
                                <Field label="Name" value={medicineForm.name} onChange={(value) => setMedicineForm((previous) => ({ ...previous, name: value }))} disabled={!canEdit} />
                                <Field label="SKU" value={medicineForm.sku} onChange={(value) => setMedicineForm((previous) => ({ ...previous, sku: value }))} disabled={!canEdit} />
                                <Field label="Category" value={medicineForm.category} onChange={(value) => setMedicineForm((previous) => ({ ...previous, category: value }))} disabled={!canEdit} />
                                <Field label="Unit" value={medicineForm.unit} onChange={(value) => setMedicineForm((previous) => ({ ...previous, unit: value }))} disabled={!canEdit} />
                                <Field label="Reorder level" value={medicineForm.reorder_level} onChange={(value) => setMedicineForm((previous) => ({ ...previous, reorder_level: value }))} disabled={!canEdit} />
                                <Field label="Ideal stock" value={medicineForm.ideal_stock} onChange={(value) => setMedicineForm((previous) => ({ ...previous, ideal_stock: value }))} disabled={!canEdit} />
                                <Field label="Description" value={medicineForm.description} onChange={(value) => setMedicineForm((previous) => ({ ...previous, description: value }))} disabled={!canEdit} textarea />
                                <label className="switch-field">
                                    <input type="checkbox" checked={medicineForm.active} onChange={(event) => setMedicineForm((previous) => ({ ...previous, active: event.target.checked }))} disabled={!canEdit} />
                                    <span>Active</span>
                                </label>
                            </FormGrid>
                            <div className="action-row">
                                <button className="primary inline" onClick={saveMedicine} disabled={!canEdit}>Save medicine</button>
                                <button
                                    className="secondary inline"
                                    onClick={() => {
                                        setEditingMedicineId(null);
                                        setMedicineForm(emptyMedicineForm);
                                    }}
                                >
                                    Reset
                                </button>
                            </div>
                        </div>

                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Catalogue</div>
                                    <h3>Medicines and stock policy</h3>
                                </div>
                            </div>
                            <div className="table-toolbar">
                                <input type="search" value={medicineSearch} onChange={(event) => setMedicineSearch(event.target.value)} placeholder="Search medicine, SKU, category, or description..." />
                                {medicineSearch && <button className="secondary inline" onClick={() => setMedicineSearch('')}>Clear</button>}
                            </div>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>SKU</th>
                                        <th>Category</th>
                                        <th>Reorder</th>
                                        <th>Usable stock</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredMedicines.map((medicine) => (
                                        <tr key={medicine.id}>
                                            <td>{medicine.name}</td>
                                            <td>{medicine.sku}</td>
                                            <td>{medicine.category}</td>
                                            <td>{medicine.reorder_level}</td>
                                            <td>{availableUnitsByMedicine.get(medicine.id) ?? 0} pharmacy + {availableDepartmentUnitsByMedicine.get(medicine.id) ?? 0} department {medicine.unit} · {dashboardData.batches.filter((batch) => batch.medicine_id === medicine.id).length} batches</td>
                                            <td>{medicine.active ? 'Active' : 'Inactive'}</td>
                                            <td>
                                                <div className="table-actions">
                                                    <button className="ghost" onClick={() => startMedicineEdit(medicine)} disabled={!canEdit}>Edit</button>
                                                    <button className="ghost danger" onClick={() => deleteMedicine(medicine.id)} disabled={!canEdit}>Delete</button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {!filteredMedicines.length && <tr><td colSpan={7}>No medicines match this search.</td></tr>}
                                </tbody>
                            </table>
                            {dashboardData.medicines.filter((medicine) => !dashboardData.batches.some((batch) => batch.medicine_id === medicine.id)).length > 0 && (
                                <div className="empty-state">
                                    <strong>Catalogue medicines awaiting stock</strong>
                                    <p>These medicines are saved in the catalogue but do not have a received batch yet, so they cannot appear in stock or the storage map.</p>
                                    <div className="table-actions">
                                        {dashboardData.medicines
                                            .filter((medicine) => !dashboardData.batches.some((batch) => batch.medicine_id === medicine.id))
                                            .slice(0, 8)
                                            .map((medicine) => (
                                                <button key={medicine.id} className="ghost" onClick={() => setBatchForm((previous) => ({ ...previous, medicine_id: String(medicine.id) }))}>
                                                    Receive {medicine.name}
                                                </button>
                                            ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {activeTab === 'batches' && dashboardData && (
                    <section className="workspace-grid">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Batch CRUD</div>
                                    <h3>{editingBatchId ? 'Edit batch' : 'Create batch'}</h3>
                                    {!editingBatchId && <p className="muted">A batch is one received lot of a catalogue medicine. Receiving stock updates available quantity, FEFO, expiry alerts, transactions, and reports.</p>}
                                </div>
                                <div className="recommendation">{canEdit ? 'Editable' : 'Read only'}</div>
                            </div>
                            {batchForm.detected_expiry_date && (
                                <div className="camera-demo-notice">
                                    <strong>Detected expiry candidate: {batchForm.detected_expiry_date}</strong>
                                    {batchForm.detected_expiry_text && <p>OCR read “{batchForm.detected_expiry_text}”. Confirm it against the package before using it.</p>}
                                    <p>This candidate is separate from the active expiry date until you choose to apply it.</p>
                                    {batchForm.detected_expiry_date <= batchForm.received_on && (
                                        <p>This date is on or before the received date, so it cannot be used for a new active batch. Check the OCR and package before saving.</p>
                                    )}
                                    <button
                                        className="secondary inline"
                                        onClick={() => setBatchForm((previous) => ({
                                            ...previous,
                                            expiry_date: previous.detected_expiry_date || previous.expiry_date,
                                        }))}
                                        disabled={!canEdit || batchForm.detected_expiry_date <= batchForm.received_on}
                                    >
                                        Use candidate as active expiry
                                    </button>
                                </div>
                            )}
                            <FormGrid>
                                <Field
                                    label="Medicine"
                                    value={batchForm.medicine_id}
                                    onChange={(value) => setBatchForm((previous) => ({ ...previous, medicine_id: value }))}
                                    disabled={!canEdit || Boolean(editingBatchId)}
                                    select
                                    options={dashboardData.medicines
                                        .slice()
                                        .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime())
                                        .map((medicine) => ({
                                            label: `${medicine.name} (${medicine.sku})${medicine.active ? '' : ' — inactive; activate to receive stock'}`,
                                            value: String(medicine.id),
                                            disabled: !medicine.active,
                                        }))}
                                />
                                <Field label="Batch number" value={batchForm.batch_number} onChange={(value) => setBatchForm((previous) => ({ ...previous, batch_number: value }))} disabled={!canEdit || Boolean(editingBatchId)} />
                                <Field label="Supplier" value={batchForm.supplier} onChange={(value) => setBatchForm((previous) => ({ ...previous, supplier: value }))} disabled={!canEdit} />
                                <Field label="Quantity" value={batchForm.quantity} onChange={(value) => setBatchForm((previous) => ({ ...previous, quantity: value }))} disabled={!canEdit} />
                                <Field label="Selling price (₹)" value={batchForm.unit_price} onChange={(value) => setBatchForm((previous) => ({ ...previous, unit_price: value }))} disabled={!canEdit} type="number" />
                                <Field label="Expiry recovery price (₹/unit)" value={batchForm.recovery_unit_price} onChange={(value) => setBatchForm((previous) => ({ ...previous, recovery_unit_price: value }))} disabled={!canEdit} type="number" />
                                <Field label="Received on" value={batchForm.received_on} onChange={(value) => setBatchForm((previous) => ({ ...previous, received_on: value }))} disabled={!canEdit} type="date" />
                                <Field label="Expiry date" value={batchForm.expiry_date} onChange={(value) => setBatchForm((previous) => ({ ...previous, expiry_date: value }))} disabled={!canEdit} type="date" />
                                <Field label="Manufacture date" value={batchForm.manufactured_on} onChange={(value) => setBatchForm((previous) => ({ ...previous, manufactured_on: value }))} disabled={!canEdit} type="date" />
                                <Field label="Package size" value={batchForm.package_size} onChange={(value) => setBatchForm((previous) => ({ ...previous, package_size: value }))} disabled={!canEdit} />
                                <Field label="Package barcode" value={batchForm.package_barcode} onChange={(value) => setBatchForm((previous) => ({ ...previous, package_barcode: value }))} disabled={!canEdit} />
                                <Field label="Storage location" value={batchForm.location} onChange={(value) => setBatchForm((previous) => ({ ...previous, location: value }))} disabled={!canEdit} select options={locations.map((location) => ({ label: `${location.code} — ${location.name}`, value: location.code }))} />
                            </FormGrid>
                            <div className="action-row">
                                <button className="primary inline" onClick={saveBatch} disabled={!canEdit}>Save batch</button>
                                <button
                                    className="secondary inline"
                                    onClick={() => {
                                        setEditingBatchId(null);
                                        setBatchForm(emptyBatchForm);
                                    }}
                                >
                                    Reset
                                </button>
                            </div>
                        </div>

                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Batch stock</div>
                                    <h3>Batch and expiry tracking</h3>
                                </div>
                            </div>
                            <div className="table-toolbar">
                                <input type="search" value={batchSearch} onChange={(event) => setBatchSearch(event.target.value)} placeholder="Search medicine, batch, supplier, location, or expiry..." />
                                {batchSearch && <button className="secondary inline" onClick={() => setBatchSearch('')}>Clear</button>}
                            </div>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Medicine</th>
                                        <th>Batch</th>
                                        <th>Qty</th>
                                        <th>Expiry</th>
                                        <th>Detected expiry</th>
                                        <th>Package details</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredBatches.map((batch) => (
                                        <tr key={batch.id}>
                                            <td>{batch.medicine_name ?? batch.medicine_id}</td>
                                            <td>{batch.batch_number}</td>
                                            <td>{batch.quantity}</td>
                                            <td>{batch.expiry_date}{batch.disposal_status === 'collection_requested' && <small className="muted"> · pickup requested</small>}{batch.disposal_status === 'disposed' && <small className="muted"> · collected</small>}</td>
                                            <td>{batch.detected_expiry_date
                                                ? <><strong>{batch.detected_expiry_text ?? 'OCR candidate'}</strong><small className="muted">Unverified · {batch.detected_expiry_date}</small></>
                                                : <span className="muted">Not scanned</span>}</td>
                                            <td>{batch.manufactured_on && <small className="muted">Mfg {batch.manufactured_on}</small>}{batch.package_size && <small className="muted">{batch.package_size}</small>}{batch.package_barcode && <small className="muted">Barcode {batch.package_barcode}</small>}{!batch.manufactured_on && !batch.package_size && !batch.package_barcode && <span className="muted">Not scanned</span>}</td>
                                            <td>
                                                <div className="table-actions">
                                                    <button className="ghost" onClick={() => startBatchEdit(batch)} disabled={!canEdit}>Edit</button>
                                                    {new Date(batch.expiry_date) < new Date() && batch.disposal_status !== 'disposed' && batch.disposal_status !== 'collection_requested' && <button className="ghost danger" onClick={() => disposeExpiredBatch(batch)} disabled={!canEdit}>Request collection</button>}
                                                    {new Date(batch.expiry_date) < new Date() && batch.disposal_status !== 'disposed' && <button className="ghost" onClick={() => emailSupplierForReturn(batch)} disabled={!canEdit}>Email supplier</button>}
                                                    {batch.disposal_status === 'collection_requested' && <button className="ghost" onClick={() => confirmCollection(batch)} disabled={!canEdit}>Confirm collection</button>}
                                                    {new Date(batch.expiry_date) < new Date() && <button className="ghost" onClick={() => emailSupplierForReturn(batch)} disabled={!canEdit}>Email original supplier</button>}
                                                    <button className="ghost danger" onClick={() => deleteBatch(batch.id)} disabled={!canEdit}>Delete</button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {!filteredBatches.length && <tr><td colSpan={7}>No batches match this search.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {activeTab === 'expiry' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="expiry-top-actions">
                            <div className="panel expiry-scan-panel">
                                <div className="expiry-scan-icon">SCAN</div>
                                <div className="expiry-scan-copy"><div className="section-title">Daily expiry scan</div><h3>Check every batch before the next shift</h3><p className="muted">Refresh expiry risk, identify expired stock, and review batches that need FEFO, supplier return, quarantine, or licensed collection.</p>{expiryScanTime && <small className="muted">Last scan: {new Date(expiryScanTime).toLocaleString()}</small>}</div>
                                <button className="primary inline" onClick={runExpiryScan} disabled={loading}>{loading ? 'Scanning...' : 'Run expiry scan'}</button>
                            </div>
                            <div className="panel waste-quick-card">
                                <div className="waste-quick-icon equipment">EQ</div>
                                <div><div className="section-title">Equipment waste</div><strong>Register non-medicine waste</strong><small>{equipment.length} record{equipment.length !== 1 ? 's' : ''} · equipment, sharps, and chemical waste</small></div>
                                <button className="secondary inline" onClick={() => focusWasteSection('equipment-waste-register')} disabled={!canEdit}>Open register</button>
                            </div>
                            <div className="panel waste-quick-card">
                                <div className="waste-quick-icon pickup">BIO</div>
                                <div><div className="section-title">Licensed collection</div><strong>Schedule certified pickup</strong><small>{wastePickups.length} pickup{wastePickups.length !== 1 ? 's' : ''} · manifest and certificate tracking</small></div>
                                <button className="secondary inline" onClick={() => focusWasteSection('licensed-waste-collection')} disabled={!canEdit}>Schedule pickup</button>
                            </div>
                        </div>
                        <div className="panel">
                            <div className="panel-header"><div><div className="section-title">Expiry & waste control</div><h3>Expiry command centre</h3><p className="muted">Prioritise batches expiring within 90 days, quarantine expired stock, request supplier returns, and track the value at risk.</p></div><span className="recommendation">{expiryFilteredRows.length} batches shown</span></div>
                            <div className="expiry-metric-grid">
                                <article><span>Within 30 days</span><strong>{expiryRows.filter(({ info }) => info.daysLeft >= 0 && info.daysLeft <= 30).length}</strong><small>urgent review</small></article>
                                <article><span>Within 60 days</span><strong>{expiryRows.filter(({ info }) => info.daysLeft >= 0 && info.daysLeft <= 60).length}</strong><small>plan action</small></article>
                                <article><span>Within 90 days</span><strong>{expiryAtRisk.length}</strong><small>{expiryRiskQuantity} units at risk</small></article>
                                <article><span>Expired</span><strong>{expiredRows.length}</strong><small>quarantine required</small></article>
                                <article><span>Value at risk</span><strong>₹{expiryRiskValue.toLocaleString()}</strong><small>purchase value estimate</small></article>
                            </div>
                            <div className="table-toolbar"><input type="search" value={expirySearch} onChange={(event) => setExpirySearch(event.target.value)} placeholder="Search medicine, batch, supplier, or location..." /><select value={expiryFilter} onChange={(event) => setExpiryFilter(event.target.value)} aria-label="Filter expiry risk"><option value="all">All risk bands</option><option value="red">Under 3 months</option><option value="yellow">3–6 months</option><option value="black">Expired / disposed</option><option value="green">Healthy</option></select>{(expirySearch || expiryFilter !== 'all') && <button className="secondary inline" onClick={() => { setExpirySearch(''); setExpiryFilter('all'); }}>Clear</button>}</div>
                            <table className="data-table"><thead><tr><th>Risk</th><th>Medicine / batch</th><th>Supplier</th><th>Location</th><th>Qty</th><th>Expiry</th><th>Value at risk</th><th>Action</th></tr></thead><tbody>{expiryFilteredRows.map(({ batch, info }) => {
                                const linkedPickup = wastePickups.find((pickup) => pickup.batch_ids?.includes(batch.id) && pickup.status !== 'destroyed');
                                return <tr key={batch.id}><td><span className={`expiry-pill ${info.expiryBand}`}>{info.expiryBand === 'black' ? 'EXPIRED' : info.expiryLabel}</span></td><td><strong>{batch.medicine_name ?? batch.medicine_id}</strong><small className="muted">{batch.batch_number}</small></td><td>{batch.supplier}</td><td>{batch.location}</td><td>{batch.quantity}</td><td>{batch.expiry_date}<small className="muted"> · {info.daysLeft} days</small></td><td>₹{(batch.quantity * batch.unit_price).toLocaleString()}<small className="muted"> recovery ₹{(batch.quantity * batch.recovery_unit_price).toLocaleString()}</small></td><td><div className="table-actions">{(info.expiryBand === 'yellow' || info.expiryBand === 'red') && <button className="ghost" onClick={() => emailSupplierForExpiry(batch)} disabled={!canEdit}>Notify supplier</button>}{info.expiryBand === 'black' && batch.disposal_status !== 'disposed' && <button className="ghost" onClick={() => emailSupplierForReturn(batch)} disabled={!canEdit}>Return request</button>}{info.expiryBand === 'black' && batch.disposal_status !== 'collection_requested' && batch.disposal_status !== 'disposed' && <button className="ghost danger" onClick={() => disposeExpiredBatch(batch)} disabled={!canEdit}>Quarantine / collect</button>}{batch.disposal_status === 'collection_requested' && (linkedPickup ? <small>Pickup {linkedPickup.pickup_number} scheduled</small> : <button className="ghost" onClick={() => confirmCollection(batch)} disabled={!canEdit}>Confirm collection</button>)}{batch.disposal_status === 'disposed' && <span>Disposed</span>}</div></td></tr>;
                            })}{!expiryFilteredRows.length && <tr><td colSpan={8}>No batches match this expiry filter.</td></tr>}</tbody></table>
                        </div>
                        <div className="waste-workflow-grid">
                            <div className="panel waste-workflow-panel" id="equipment-waste-register">
                                <div className="panel-header"><div><div className="section-title">01 · Equipment waste register</div><h3>Register equipment and non-medicine waste</h3><p className="muted">Use this register for devices, sharps, infectious, cytotoxic, chemical, and general equipment. Medicine batches stay in the expiry table above.</p></div><span className="recommendation">{equipment.length} records</span></div>
                                <FormGrid>
                                    <Field label="Equipment name" value={equipmentForm.name} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, name: value }))} disabled={!canEdit} />
                                    <Field label="Asset / barcode number" value={equipmentForm.asset_number} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, asset_number: value }))} disabled={!canEdit} />
                                    <Field label="Equipment type" value={equipmentForm.equipment_type} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, equipment_type: value }))} disabled={!canEdit} />
                                    <Field label="Waste category" value={equipmentForm.waste_category} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, waste_category: value }))} disabled={!canEdit} select options={['Expired medicines', 'Sharps / needles', 'Cytotoxic', 'Infectious', 'Chemical', 'General equipment'].map((value) => ({ label: value, value }))} />
                                    <Field label="Quantity" value={equipmentForm.quantity} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, quantity: value }))} disabled={!canEdit} type="number" />
                                    <Field label="Expiry date (optional)" value={equipmentForm.expiry_date} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, expiry_date: value }))} disabled={!canEdit} type="date" />
                                    <Field label="Condition" value={equipmentForm.condition} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, condition: value }))} disabled={!canEdit} select options={['usable', 'damaged', 'expired', 'contaminated'].map((value) => ({ label: value, value }))} />
                                    <Field label="Quarantine location" value={equipmentForm.location} onChange={(value) => setEquipmentForm((previous) => ({ ...previous, location: value }))} disabled={!canEdit} />
                                </FormGrid>
                                <div className="action-row"><button className="primary inline" onClick={saveEquipment} disabled={!canEdit}>Add equipment record</button></div>
                                <table className="data-table"><thead><tr><th>Item</th><th>Asset</th><th>Category</th><th>Qty</th><th>Condition</th><th>Status</th></tr></thead><tbody>{equipment.map((item) => <tr key={item.id}><td>{item.name}<small className="muted"> · {item.equipment_type}</small></td><td>{item.asset_number}</td><td>{item.waste_category}</td><td>{item.quantity} {item.unit}</td><td>{item.condition}</td><td>{item.waste_status}</td></tr>)}</tbody></table>
                            </div>
                            <div className="panel waste-workflow-panel" id="licensed-waste-collection">
                                <div className="panel-header"><div><div className="section-title">02 · Licensed waste collection</div><h3>Schedule certified collection</h3><p className="muted">Choose a licensed biomedical-waste vendor, schedule handover, record the manifest, and finally attach the destruction certificate.</p></div><span className="recommendation">{wastePickups.length} pickups</span></div>
                                <FormGrid>
                                    <Field label="Licensed vendor" value={pickupForm.vendor_name} onChange={(value) => { const vendor = suppliers.find((item) => item.company_name === value); setPickupForm((previous) => ({ ...previous, vendor_name: value, vendor_contact: vendor ? `${vendor.contact_person} · ${vendor.waste_license_number ?? vendor.phone}` : previous.vendor_contact })); }} disabled={!canEdit} select options={suppliers.filter((supplier) => supplier.waste_vendor).map((supplier) => ({ label: `${supplier.company_name} (${supplier.waste_license_number})`, value: supplier.company_name }))} />
                                    <Field label="Vendor contact / licence" value={pickupForm.vendor_contact} onChange={(value) => setPickupForm((previous) => ({ ...previous, vendor_contact: value }))} disabled={!canEdit} />
                                    <Field label="Pickup date" value={pickupForm.scheduled_date} onChange={(value) => setPickupForm((previous) => ({ ...previous, scheduled_date: value }))} disabled={!canEdit} type="date" />
                                    <Field label="Waste stream" value={pickupForm.waste_category} onChange={(value) => setPickupForm((previous) => ({ ...previous, waste_category: value }))} disabled={!canEdit} select options={['Expired medicines', 'Sharps / needles', 'Cytotoxic', 'Infectious', 'Chemical', 'General equipment'].map((value) => ({ label: value, value }))} />
                                    <Field label="Additional items / quantities (optional when selecting records)" value={pickupForm.item_summary} onChange={(value) => setPickupForm((previous) => ({ ...previous, item_summary: value }))} disabled={!canEdit} />
                                    <Field label="Notes" value={pickupForm.notes} onChange={(value) => setPickupForm((previous) => ({ ...previous, notes: value }))} disabled={!canEdit} />
                                </FormGrid>
                                <div className="pickup-item-selection">
                                    <strong>Link equipment / non-medicine waste</strong>
                                    {collectibleEquipment.length ? collectibleEquipment.map((item) => (
                                        <label key={`equipment-${item.id}`} className="pickup-item-option">
                                            <input type="checkbox" checked={pickupForm.equipment_ids.includes(item.id)} disabled={!canEdit} onChange={(event) => setPickupForm((previous) => ({ ...previous, equipment_ids: event.target.checked ? [...previous.equipment_ids, item.id] : previous.equipment_ids.filter((id) => id !== item.id) }))} />
                                            <span>{item.name} · {item.asset_number} · {item.quantity} {item.unit}</span>
                                        </label>
                                    )) : <small className="muted">No unassigned equipment waste records.</small>}
                                    <strong>Link expired medicine batches</strong>
                                    {collectibleBatches.length ? collectibleBatches.map((batch) => (
                                        <label key={`batch-${batch.id}`} className="pickup-item-option">
                                            <input type="checkbox" checked={pickupForm.batch_ids.includes(batch.id)} disabled={!canEdit} onChange={(event) => setPickupForm((previous) => ({ ...previous, batch_ids: event.target.checked ? [...previous.batch_ids, batch.id] : previous.batch_ids.filter((id) => id !== batch.id) }))} />
                                            <span>{batch.medicine_name ?? batch.medicine_id} · {batch.batch_number} · {batch.quantity} units · expired {batch.expiry_date}</span>
                                        </label>
                                    )) : <small className="muted">No unassigned expired batches.</small>}
                                </div>
                                <div className="action-row"><button className="primary inline" onClick={scheduleWastePickup} disabled={!canEdit}>Schedule licensed pickup</button></div>
                                <table className="data-table"><thead><tr><th>Pickup</th><th>Vendor / stream</th><th>Date</th><th>Status</th><th>Compliance</th></tr></thead><tbody>{wastePickups.map((pickup) => <tr key={pickup.id}><td>{pickup.pickup_number}<small className="muted"> · {pickup.item_summary}</small>{(pickup.equipment_ids?.length > 0 || pickup.batch_ids?.length > 0) && <small className="muted">Linked: {[...pickup.equipment_ids.map((id) => equipment.find((item) => item.id === id)?.name ?? `Equipment #${id}`), ...pickup.batch_ids.map((id) => dashboardData?.batches.find((batch) => batch.id === id)?.batch_number ?? `Batch #${id}`)].join(', ')}</small>}</td><td>{pickup.vendor_name}<small className="muted"> · {pickup.waste_category}</small></td><td>{pickup.scheduled_date}</td><td>{pickup.status}</td><td><div className="table-actions">{pickup.status === 'scheduled' && <button className="ghost" onClick={() => updateWastePickup(pickup, 'collected')} disabled={!canEdit}>Record manifest</button>}{pickup.status === 'collected' && <button className="ghost" onClick={() => updateWastePickup(pickup, 'destroyed')} disabled={!canEdit}>Add destruction certificate</button>}{pickup.manifest_number && <small>{pickup.manifest_number}</small>}{pickup.certificate_reference && <small>{pickup.certificate_reference}</small>}</div></td></tr>)}</tbody></table>
                            </div>
                        </div>
                    </section>
                )}

                {activeTab === 'dispense' && dashboardData && (
                    <section className="workspace-grid">
                        <div className="panel">
                            <div className="panel-header"><div><div className="section-title">Barcode / QR assisted issue</div><h3>Dispense using FEFO</h3></div><div className="recommendation">{canEdit ? 'Editable' : 'Read only'}</div></div>
                            <p className="muted">Scan or enter a medicine SKU (for example MED-001), batch number, or QR barcode value. The system chooses the valid batch with the earliest expiry date.</p>
                            <FormGrid>
                                <Field label="Scanned SKU or batch number" value={dispenseLookup} onChange={setDispenseLookup} disabled={!canEdit} />
                                <Field label="Quantity to issue" value={dispenseQuantity} onChange={setDispenseQuantity} disabled={!canEdit} type="number" />
                                <Field label="Department" value={dispenseDepartment} onChange={setDispenseDepartment} disabled={!canEdit} select options={departments.map((department) => ({ label: department.name, value: department.name }))} />
                                <Field label="Note (optional)" value={dispenseNote} onChange={setDispenseNote} disabled={!canEdit} />
                            </FormGrid>
                            <div className="action-row"><button className="primary inline" onClick={dispenseMedicine} disabled={!canEdit}>Dispense FEFO stock</button></div>
                        </div>
                        <div className="panel"><div className="panel-header"><div><div className="section-title">FEFO queue</div><h3>Next eligible batches</h3><p className="muted">Batches are ordered by earliest valid expiry. Search by medicine, SKU, batch, or expiry date before choosing a batch.</p></div><span className="recommendation">{filteredFefoQueue.length} of {fefoQueue.length} eligible</span></div>
                            <div className="table-toolbar"><input type="search" value={fefoSearch} onChange={(event) => setFefoSearch(event.target.value)} placeholder="Search medicine, SKU, batch, or expiry..." />{fefoSearch && <button className="secondary inline" onClick={() => setFefoSearch('')}>Clear</button>}</div>
                            <table className="data-table"><thead><tr><th>Priority</th><th>Medicine</th><th>Batch / QR value</th><th>Expiry</th><th>Available</th><th>Action</th></tr></thead><tbody>{filteredFefoQueue.slice(0, 30).map((batch, index) => <tr key={batch.id}><td><strong>#{index + 1}</strong></td><td>{batch.medicine_name}</td><td>{batch.batch_number}</td><td>{batch.expiry_date}</td><td>{batch.quantity}</td><td><button className="ghost" onClick={() => { setDispenseLookup(batch.batch_number); setDispenseQuantity('1'); }}>Use batch</button></td></tr>)}{filteredFefoQueue.length === 0 && <tr><td colSpan={6}>No eligible batch matches this search.</td></tr>}</tbody></table>
                        </div>
                    </section>
                )}

                {activeTab === 'sales' && dashboardData && (
                    <section className="workspace-grid sales-workspace">
                        <div className="panel sales-panel">
                            <div className="panel-header"><div><div className="section-title">Pharmacy counter</div><h3>Select medicine, then complete the buyer details</h3><p className="muted">Choose an available batch below. Medicine, batch number and approved price are filled automatically. The displayed catalogue is seeded demo stock; replace it with your real inventory through Import CSV.</p></div><span className="recommendation">FEFO protected</span></div>
                            <div className="sale-search"><input value={saleSearch} onChange={(event) => setSaleSearch(event.target.value)} placeholder="Search available medicine, SKU, or batch number..." /><span>{saleMedicineCards.length} medicines · {availableSaleBatches.length} batches</span></div>
                            <div className="sale-selected-banner">
                                {selectedSaleBatch ? (
                                    <>
                                        <div>
                                            <span className="section-title">Selected for billing</span>
                                            <strong>{selectedSaleBatch.medicine_name}</strong>
                                            <small>Batch {selectedSaleBatch.batch_number} · Expires {selectedSaleBatch.expiry_date}</small>
                                        </div>
                                        <div>
                                            <strong>₹{selectedSaleBatch.unit_price.toFixed(2)}</strong>
                                            <small>{selectedSaleBatch.quantity} units available</small>
                                        </div>
                                    </>
                                ) : (
                                    <span>Select a medicine below to prefill batch number and price.</span>
                                )}
                            </div>
                            <div className="quick-bill-controls">
                                <FormGrid>
                                <Field label="Medicine" value={selectedSaleBatch?.medicine_name ?? ''} onChange={() => {}} disabled />
                                <Field label="Selected SKU or batch number" value={saleLookup} onChange={() => {}} disabled />
                                <Field label="Unit price (₹)" value={salePrice} onChange={() => {}} type="number" disabled />
                                <Field label="Quantity" value={saleQuantity} onChange={setSaleQuantity} type="number" />
                                </FormGrid>
                                <div className="action-row"><button className="primary inline" onClick={addSaleToCart} disabled={!canEdit || !selectedSaleBatch}>Add medicine to bill</button></div>
                            </div>
                            <div className="sale-catalogue">
                                {saleMedicineCards.map((entry) => (
                                    <button key={entry.medicineId} className={selectedSaleBatch?.medicine_id === entry.medicineId ? 'sale-medicine selected' : 'sale-medicine'} onClick={() => selectSaleMedicine(entry.medicineId)}>
                                        <span>
                                            <strong>{entry.medicineName}</strong>
                                            <small>{entry.batchCount} batch{entry.batchCount > 1 ? 'es' : ''} available · Next expiry {entry.nextBatch.expiry_date}</small>
                                        </span>
                                        <span>
                                            <b>{entry.availableQuantity} total in stock</b>
                                            <em>FEFO batch {entry.nextBatch.batch_number}</em>
                                        </span>
                                    </button>
                                ))}
                                {saleMedicineCards.length === 0 && <div className="empty-state">No saleable medicine is currently available. Stock must have quantity above zero, be active, and not be expired.</div>}
                            </div>
                        </div>
                        <aside className="panel bill-preview">
                            <div className="bill-cart">
                                <div className="panel-header"><div><div className="section-title">Current bill</div><h3>{saleCart.length} medicine{saleCart.length === 1 ? '' : 's'}</h3></div>{saleCart.length > 0 && <button className="ghost danger" onClick={() => setSaleCart([])}>Clear cart</button>}</div>
                                {saleCart.length > 0 ? <div className="bill-cart-items">{saleCart.map((line) => (
                                    <div className="invoice-line" key={line.medicine_id}>
                                        <span>{line.medicine_name}<small>{line.sku} · Qty {line.quantity} · {line.available_quantity} available</small></span>
                                        <button className="ghost danger" onClick={() => setSaleCart((previous) => previous.filter((entry) => entry.medicine_id !== line.medicine_id))}>Remove</button>
                                    </div>
                                ))}</div> : <div className="bill-empty">Choose a medicine and add it to build a multi-item bill.</div>}
                                <FormGrid>
                                    <label className="field"><span>CRM customer (optional)</span><select value={saleCustomerId} onChange={(event) => {
                                        const customer = customers.find((entry) => entry.id === Number(event.target.value));
                                        setSaleCustomerId(event.target.value);
                                        if (customer) { setBuyerName(customer.name); setBuyerPhone(customer.phone ?? ''); }
                                    }}><option value="">Walk-in / unlinked buyer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}</option>)}</select></label>
                                    <Field label="Buyer name" value={buyerName} onChange={setBuyerName} />
                                    <Field label="Buyer phone (optional)" value={buyerPhone} onChange={setBuyerPhone} />
                                </FormGrid>
                                <div className="action-row">
                                    <button className="primary inline" onClick={sellMedicine} disabled={!canEdit || saleCart.length === 0 || buyerName.trim().length < 2}>Complete sale & generate bill</button>
                                    <button className="secondary inline" onClick={() => { setLatestBill(null); setSaleCart([]); setSaleSearch(''); setSaleLookup(''); setSelectedSaleBatchId(null); setSalePrice('0'); }}>Clear bill</button>
                                </div>
                            </div>
                            <div className="latest-invoice" id="latest-invoice">
                                <div className="panel-header"><div><div className="section-title">Buyer bill</div><h3>{latestBill ? latestBill.invoice_number : 'Ready to generate'}</h3></div>{latestBill && <button className="ghost" onClick={() => window.print()}>Print bill</button>}</div>
                                {latestBill ? <div className="invoice-sheet"><div className="invoice-brand">ArogyaMitra Pharmacy <span>INVOICE</span></div><p><strong>Buyer:</strong> {latestBill.buyer_name}<br />{latestBill.buyer_phone && <><strong>Phone:</strong> {latestBill.buyer_phone}<br /></>}<strong>Date:</strong> {parseInvoiceDate(latestBill.sold_at).toLocaleString()}</p>{latestBill.items.map((line, index) => <div className="invoice-line" key={`${line.sku}-${index}`}><span>{line.medicine_name}<small>{line.sku} · Batch {line.batch_number}</small><small>{line.quantity} × ₹{line.unit_price.toFixed(2)} each</small></span><b>₹{line.total_amount.toFixed(2)}</b></div>)}<div className="invoice-total"><span>Invoice total</span><strong>₹{latestBill.total_amount.toFixed(2)}</strong></div><small>Sold by {latestBill.sold_by} · Payment is tracked separately in the business workspace.</small></div> : <div className="bill-empty">Complete a sale to create an itemised, printable buyer bill.</div>}
                            </div>
                        </aside>
                        <div className="panel sales-history-panel">
                            <div className="panel-header"><div><div className="section-title">Bill history</div><h3>Today’s and previous bills</h3><p className="muted">Every generated bill is saved here. Select a bill to reopen it in the preview and print it.</p></div><span className="recommendation">{saleInvoices.length} bills</span></div>
                            {[{ title: "Today's bills", invoices: billHistory.today }, { title: 'Previous bills', invoices: billHistory.previous }].map(({ title, invoices }) => (
                                <div className="bill-history-group" key={title}>
                                    <div className="bill-history-heading"><h4>{title}</h4><span>{invoices.length} bill{invoices.length === 1 ? '' : 's'}</span></div>
                                    {invoices.length > 0 ? (
                                        <div className="table-scroll">
                                            <table className="data-table">
                                                <thead><tr><th>Bill number</th><th>Buyer</th><th>Date & time</th><th>Items</th><th>Total</th><th>Action</th></tr></thead>
                                                <tbody>{invoices.map((invoice) => (
                                                    <tr key={invoice.invoice_number}>
                                                        <td><strong>{invoice.invoice_number}</strong></td>
                                                        <td>{invoice.buyer_name}</td>
                                                        <td>{parseInvoiceDate(invoice.sold_at).toLocaleString()}</td>
                                                        <td>{invoice.items.length}</td>
                                                        <td>₹{invoice.total_amount.toFixed(2)}</td>
                                                        <td><button className="ghost" onClick={() => {
                                                            setLatestBill(invoice);
                                                            document.getElementById('latest-invoice')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                        }}>View bill</button></td>
                                                    </tr>
                                                ))}</tbody>
                                            </table>
                                        </div>
                                    ) : <div className="bill-empty">{title === "Today's bills" ? 'No bills have been generated today.' : 'No previous bills yet.'}</div>}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {activeTab === 'import' && (
                    <section className="workspace-grid single-column"><div className="panel">
                        <div className="panel-header"><div><div className="section-title">Data import</div><h3>Upload your medicine catalogue</h3></div><div className="recommendation">{canEdit ? 'Editable' : 'Read only'}</div></div>
                        <p className="muted">Upload a UTF-8 CSV. Required columns: <strong>name, sku</strong>. Optional: category, unit, reorder_level, ideal_stock, description. Existing SKUs are updated; new SKUs are created.</p>
                        <div className="action-row"><input type="file" accept=".csv,text/csv" disabled={!canEdit} onChange={(event) => setImportFile(event.target.files?.[0] ?? null)} /><button className="primary inline" onClick={uploadMedicines} disabled={!canEdit || !importFile}>Upload catalogue</button></div>
                    </div></section>
                )}

                {activeTab === 'reports' && (
                    <section className="workspace-grid single-column">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Reports</div>
                                    <h3>Download inventory and alert exports</h3>
                                </div>
                            </div>
                            <div className="report-grid">
                                <button className="report-card" onClick={() => downloadFile('/reports/inventory.csv', token)}>Inventory CSV</button>
                                <button className="report-card" onClick={() => downloadFile('/reports/alerts.csv', token)}>Alerts CSV</button>
                                <button className="report-card" onClick={() => downloadFile('/reports/alerts.pdf', token)}>Alerts PDF</button>
                            </div>
                        </div>
                    </section>
                )}

                {activeTab === 'audit' && currentUser.role === 'admin' && (
                    <section className="workspace-grid single-column">
                        <div className="panel">
                            <div className="panel-header">
                                <div><div className="section-title">Accountability</div><h3>Pharmacy audit log</h3><p className="muted">Tenant-scoped records of stock, expiry, communication, and procurement actions.</p></div>
                                <span className="recommendation">{auditLogs.length} events</span>
                            </div>
                            <div className="table-scroll">
                                <table className="data-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>
                                    {auditLogs.map((log) => <tr key={log.id}><td>{new Date(log.action_time).toLocaleString()}</td><td>{log.actor_username}</td><td><strong>{log.action}</strong></td><td>{log.entity_name} #{log.entity_id}</td><td>{log.description}</td></tr>)}
                                    {!auditLogs.length && <tr><td colSpan={5}>No audit events have been recorded for this pharmacy yet.</td></tr>}
                                </tbody></table>
                            </div>
                        </div>
                    </section>
                )}

                {activeTab === 'procurement' && currentUser.role === 'admin' && (
                    <section className="workspace-grid single-column">
                        <div className="panel procurement-hero">
                            <div className="panel-header"><div><div className="section-title">Automated procurement</div><h3>Safety alerts → admin review → supplier order → pro forma invoice</h3><p className="muted">A scan groups low-stock and near-expiry risks into reviewable requests. Nothing is sent to a supplier until you explicitly approve it.</p></div><button className="primary inline" onClick={scanProcurement}>Run safety scan</button></div>
                        </div>
                        <div className="panel procurement-section">
                            <div className="procurement-section-heading"><div><div className="section-title">Approval queue</div><h3>Approve & send orders</h3></div><span className="recommendation">{requestsAwaitingApproval.length} awaiting</span></div>
                            {requestsAwaitingApproval.length
                                ? <div className="procurement-list">{requestsAwaitingApproval.map(renderProcurementRequest)}</div>
                                : <div className="procurement-empty">No requests are waiting for approval.</div>}
                        </div>
                        <div className="panel procurement-section">
                            <div className="procurement-section-heading"><div><div className="section-title">Order history</div><h3>Approved / sent requests</h3></div><span className="recommendation">{sentProcurementRequests.length} sent</span></div>
                            {sentProcurementRequests.length
                                ? <div className="procurement-list">{sentProcurementRequests.map(renderProcurementRequest)}</div>
                                : <div className="procurement-empty">No orders have been sent yet.</div>}
                        </div>
                    </section>
                )}

                {activeTab === 'suppliers' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Suppliers</div>
                                    <h3>Approved hospital distributors</h3>
                                </div>
                            </div>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Company</th>
                                        <th>Contact</th>
                                        <th>Phone</th>
                                        <th>GST</th>
                                        <th>Address</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {suppliers.map((supplier) => (
                                        <tr key={supplier.id}>
                                            <td>{supplier.company_name}</td>
                                            <td>{supplier.contact_person}</td>
                                            <td>{supplier.phone}</td>
                                            <td>{supplier.gst_number}</td>
                                            <td>{supplier.address}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {activeTab === 'transactions' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Transactions</div>
                                    <h3>Inventory activity centre</h3>
                                    <p className="muted">A clear history of stock entering, leaving, and moving between pharmacy and departments.</p>
                                </div>
                                <span className="recommendation">{filteredTransactions.length} shown</span>
                            </div>
                            <div className="transaction-overview">
                                <article><span className="transaction-icon inbound">IN</span><div><strong>{transactions.filter((transaction) => ['Purchase', 'Receipt', 'Procurement'].includes(transaction.transaction_type)).length}</strong><small>Stock received</small></div></article>
                                <article><span className="transaction-icon outbound">OUT</span><div><strong>{transactions.filter((transaction) => ['Sale', 'Dispense'].includes(transaction.transaction_type)).length}</strong><small>Stock issued</small></div></article>
                                <article><span className="transaction-icon total">ALL</span><div><strong>{transactions.length}</strong><small>Total movements</small></div></article>
                            </div>
                            <div className="table-toolbar">
                                <input type="search" value={transactionSearch} onChange={(event) => setTransactionSearch(event.target.value)} placeholder="Search medicine, reference, department..." />
                                <select value={transactionType} onChange={(event) => setTransactionType(event.target.value)} aria-label="Filter transaction type">{transactionTypes.map((type) => <option key={type}>{type}</option>)}</select>
                                {(transactionSearch || transactionType !== 'All') && <button className="secondary inline" onClick={() => { setTransactionSearch(''); setTransactionType('All'); }}>Clear</button>}
                            </div>
                            <div className="transaction-feed">
                            {filteredTransactions.slice(0, 50).map((transaction) => (
                                <article className="transaction-entry" key={transaction.id}>
                                    <span className={`transaction-type-mark ${transaction.transaction_type.toLowerCase()}`}>{transaction.transaction_type === 'Dispense' ? '→' : transaction.transaction_type === 'Sale' ? '₹' : '＋'}</span>
                                    <div className="transaction-entry-main"><div><strong>{transaction.medicine_name ?? `Medicine #${transaction.medicine_id}`}</strong><small>{transaction.transaction_type} · {transaction.transaction_date}</small></div><b>{transaction.transaction_type === 'Sale' || transaction.transaction_type === 'Dispense' ? '-' : '+'}{transaction.quantity} units</b></div>
                                    <div className="transaction-entry-meta"><span>{transaction.department ? `${transaction.department} · ` : ''}{transaction.reference}</span><small>{transaction.note ?? 'Recorded inventory movement'}</small></div>
                                </article>
                            ))}
                            </div>
                            {!filteredTransactions.length && <div className="empty-state">No transactions match the current filters.</div>}
                        </div>
                    </section>
                )}

                {activeTab === 'finance' && dashboardData && (
                    <section className="finance-page">
                        <div className="panel finance-intro">
                            <div>
                                <div className="section-title">Finance centre</div>
                                <h3>Sales invoiced and purchases committed</h3>
                                <p className="muted">Sales show invoice value, not collected cash. Payment receipts and invoice balances are tracked separately in the business workspace.</p>
                            </div>
                            <div className="finance-updated">Live pharmacy totals</div>
                        </div>

                        <div className="finance-summary">
                            <StatCard label="Sales invoiced" value={`₹${(financials?.sales_total ?? 0).toLocaleString()}`} tone="teal" />
                            <StatCard label="Bills issued" value={financials?.sales_count ?? 0} tone="blue" />
                            <StatCard label="Purchase committed" value={`₹${(financials?.purchases_total ?? 0).toLocaleString()}`} tone="gold" />
                            <StatCard label="Supplier orders" value={financials?.purchase_count ?? 0} tone="red" />
                        </div>

                        <div className="finance-ledgers">
                            <div className="panel finance-ledger">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Sales ledger</div>
                                        <h3>Customer invoices issued</h3>
                                    </div>
                                    <strong className="ledger-total">₹{(financials?.sales_total ?? 0).toLocaleString()}</strong>
                                </div>
                                {latestBill ? (
                                    <div className="finance-highlight">
                                        <span className="finance-highlight-icon">₹</span>
                                        <div>
                                            <strong>{latestBill.invoice_number}</strong>
                                            <span>{latestBill.items.length} medicine{latestBill.items.length === 1 ? '' : 's'} · {latestBill.buyer_name}</span>
                                            <small>{new Date(latestBill.sold_at).toLocaleString()} · {latestBill.quantity} units</small>
                                        </div>
                                        <b>₹{latestBill.total_amount.toLocaleString()}</b>
                                    </div>
                                ) : (
                                    <div className="empty-state">No sales recorded yet. Completed customer bills will appear here.</div>
                                )}
                                <button className="secondary inline" onClick={() => navigate('sales')}>Open sales & billing</button>
                            </div>

                            <div className="panel finance-ledger">
                                <div className="panel-header">
                                    <div>
                                        <div className="section-title">Purchase ledger</div>
                                        <h3>Supplier orders and commitments</h3>
                                    </div>
                                    <strong className="ledger-total purchase">₹{(financials?.purchases_total ?? 0).toLocaleString()}</strong>
                                </div>
                                <div className="table-scroll">
                                    <table className="data-table">
                                        <thead><tr><th>Order</th><th>Supplier</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
                                        <tbody>
                                            {purchaseOrders.map((order) => (
                                                <tr key={order.id}>
                                                    <td><strong>{order.po_number}</strong></td>
                                                    <td>{order.supplier_name}</td>
                                                    <td>{order.order_date}</td>
                                                    <td className="amount-purchase">₹{order.total_amount.toLocaleString()}</td>
                                                    <td><span className="status-label">{order.status}</span></td>
                                                </tr>
                                            ))}
                                            {!purchaseOrders.length && <tr><td colSpan={5}>No supplier orders recorded yet.</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                                <button className="secondary inline" onClick={() => navigate('procurement')}>Open procurement</button>
                            </div>
                        </div>
                    </section>
                )}

                {activeTab === 'business' && (
                    <section className="workspace-grid business-workspace">
                        <div className="panel gst-profile-panel">
                            <div className="panel-header"><div><div className="section-title">GST and tax</div><h3>Optional pharmacy tax profile</h3></div><span className="recommendation">Additive module</span></div>
                            <div className="gst-scope-note"><strong>Profile only — GST is not applied to invoices.</strong><span>Sale invoices and accounting totals currently exclude calculated GST. This profile is not a GST-compliant invoice or tax filing record.</span></div>
                            <div className="tax-profile-summary">
                                <div><small>Profile status</small><strong>{taxProfile ? 'Configured' : 'Not configured'}</strong></div>
                                <div><small>Saved GSTIN</small><strong>{taxProfile?.gstin || 'Not set'}</strong></div>
                                <div><small>Default rate</small><strong>{taxProfile?.default_gst_rate ?? 0}%</strong></div>
                                <div><small>State code</small><strong>{taxProfile?.state_code || 'Not set'}</strong></div>
                            </div>
                            <FormGrid>
                                <Field label="GSTIN" value={businessForm.gstin} onChange={(value) => setBusinessForm((previous) => ({ ...previous, gstin: value }))} />
                                <Field label="Legal name" value={businessForm.legal_name} onChange={(value) => setBusinessForm((previous) => ({ ...previous, legal_name: value }))} />
                                <label className="field"><span>Default GST rate (%)</span><input type="number" min="0" max="100" step="0.01" value={businessForm.default_gst_rate} onChange={(event) => setBusinessForm((previous) => ({ ...previous, default_gst_rate: event.target.value }))} /></label>
                                <Field label="State code" value={businessForm.state_code} onChange={(value) => setBusinessForm((previous) => ({ ...previous, state_code: value }))} />
                            </FormGrid>
                            <button className="primary inline" onClick={saveTaxProfile} disabled={currentUser?.role !== 'admin'}>Save GST profile</button>
                            {currentUser?.role !== 'admin' && <small className="muted">Only a pharmacy administrator can change this profile.</small>}
                        </div>
                        <div className="panel accounting-summary-panel">
                            <div className="panel-header"><div><div className="section-title">Accounting summary</div><h3>Invoice and payment position</h3><p className="muted">Payments received includes allocated and unallocated receipts. Only payments linked to an invoice reduce its outstanding balance.</p></div><span className="recommendation">{saleInvoices.length} invoices</span></div>
                            <div className="accounting-stats">
                                <StatCard label="Sales invoiced" value={`₹${(accountingSummary?.sales_total ?? 0).toLocaleString()}`} tone="teal" />
                                <StatCard label="Payments received" value={`₹${(accountingSummary?.payments_received ?? 0).toLocaleString()}`} tone="blue" />
                                <StatCard label="Outstanding" value={`₹${(accountingSummary?.outstanding ?? 0).toLocaleString()}`} tone="gold" />
                                <StatCard label="Recorded debits" value={`₹${(accountingSummary?.debit_total ?? 0).toLocaleString()}`} tone="red" />
                                <StatCard label="Recorded credits" value={`₹${(accountingSummary?.credit_total ?? 0).toLocaleString()}`} tone="blue" />
                                <StatCard label="GST recorded" value={`₹${(accountingSummary?.gst_total ?? 0).toLocaleString()}`} tone="gold" />
                            </div>
                            <div className="payment-entry">
                                <div className="section-title">Record a payment</div>
                                <FormGrid>
                                    <label className="field"><span>Apply payment to invoice (optional)</span><select value={businessForm.payment_invoice_number} onChange={(event) => setBusinessForm((previous) => ({ ...previous, payment_invoice_number: event.target.value }))}><option value="">Unallocated payment</option>{saleInvoices.map((invoice) => {
                                        const paid = payments.filter((payment) => payment.invoice_number === invoice.invoice_number && payment.status === 'recorded').reduce((total, payment) => total + payment.amount, 0);
                                        const balance = Math.max(invoice.total_amount - paid, 0);
                                        return balance > 0 ? <option key={invoice.invoice_number} value={invoice.invoice_number}>{invoice.invoice_number} · {invoice.buyer_name} · due ₹{balance.toFixed(2)}</option> : null;
                                    })}</select></label>
                                    <Field label="Payment amount (₹)" value={businessForm.payment_amount} onChange={(value) => setBusinessForm((previous) => ({ ...previous, payment_amount: value }))} type="number" />
                                    <Field label="Payment method" value={businessForm.payment_method} onChange={(value) => setBusinessForm((previous) => ({ ...previous, payment_method: value }))} />
                                </FormGrid>
                                <small className="muted">Unallocated payments are recorded but do not reduce invoice balances.</small>
                                <button className="primary inline" onClick={recordPayment}>Record payment</button>
                            </div>
                        </div>
                        <div className="panel">
                            <div className="section-title">Customer CRM</div>
                            <h3>Customer register</h3>
                            <FormGrid><Field label="Customer name" value={businessForm.customer_name} onChange={(value) => setBusinessForm((previous) => ({ ...previous, customer_name: value }))} /><Field label="Phone" value={businessForm.customer_phone} onChange={(value) => setBusinessForm((previous) => ({ ...previous, customer_phone: value }))} /><Field label="Email (optional)" value={businessForm.customer_email} onChange={(value) => setBusinessForm((previous) => ({ ...previous, customer_email: value }))} /></FormGrid>
                            <button className="primary inline" onClick={createCustomer}>Add customer</button>
                            <div className="table-toolbar"><input type="search" value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search customers by name, phone, or email..." /></div>
                            <div className="table-scroll"><table className="data-table"><thead><tr><th>Name</th><th>Contact</th><th>Prescriptions</th><th>Sales</th><th>Outstanding</th></tr></thead><tbody>{customers.filter((customer) => `${customer.name} ${customer.phone ?? ''} ${customer.email ?? ''}`.toLowerCase().includes(customerSearch.toLowerCase())).map((customer) => {
                                const invoices = saleInvoices.filter((invoice) => invoice.customer_id === customer.id);
                                const due = invoices.reduce((sum, invoice) => sum + Math.max(invoice.total_amount - payments.filter((payment) => payment.invoice_number === invoice.invoice_number && payment.status === 'recorded').reduce((paid, payment) => paid + payment.amount, 0), 0), 0);
                                return <tr key={customer.id}><td><strong>{customer.name}</strong></td><td>{customer.phone ?? '—'}<small>{customer.email ?? ''}</small></td><td>{prescriptions.filter((prescription) => prescription.customer_id === customer.id).length}</td><td>{invoices.length}</td><td>₹{due.toLocaleString()}</td></tr>;
                            })}{!customers.length && <tr><td colSpan={5}>No customers yet. Add one, then select them when creating a sale or prescription.</td></tr>}</tbody></table></div>
                        </div>
                        <div className="panel">
                            <div className="section-title">Prescriptions</div>
                            <h3>Patient prescription register</h3>
                            <FormGrid>
                                <label className="field"><span>Link to customer (optional)</span><select value={businessForm.prescription_customer_id} onChange={(event) => {
                                    const customer = customers.find((entry) => entry.id === Number(event.target.value));
                                    setBusinessForm((previous) => ({ ...previous, prescription_customer_id: event.target.value, patient_name: customer?.name ?? previous.patient_name }));
                                }}><option value="">Unlinked patient</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label>
                                <Field label="Patient name" value={businessForm.patient_name} onChange={(value) => setBusinessForm((previous) => ({ ...previous, patient_name: value }))} /><Field label="Doctor name" value={businessForm.doctor_name} onChange={(value) => setBusinessForm((previous) => ({ ...previous, doctor_name: value }))} /><Field label="Prescription number" value={businessForm.prescription_number} onChange={(value) => setBusinessForm((previous) => ({ ...previous, prescription_number: value }))} /><Field label="Medicine summary" value={businessForm.medicine_summary} onChange={(value) => setBusinessForm((previous) => ({ ...previous, medicine_summary: value }))} />
                            </FormGrid>
                            <button className="primary inline" onClick={createPrescription}>Save prescription</button>
                            <div className="table-toolbar"><input type="search" value={prescriptionSearch} onChange={(event) => setPrescriptionSearch(event.target.value)} placeholder="Search patient, doctor, or prescription number..." /></div>
                            <div className="table-scroll"><table className="data-table"><thead><tr><th>Patient</th><th>Doctor</th><th>Prescription</th><th>Medicine summary</th><th>Date</th></tr></thead><tbody>{prescriptions.filter((prescription) => `${prescription.patient_name} ${prescription.doctor_name ?? ''} ${prescription.prescription_number} ${prescription.medicine_summary}`.toLowerCase().includes(prescriptionSearch.toLowerCase())).map((prescription) => <tr key={prescription.id}><td>{prescription.patient_name}{prescription.customer_id && <small>CRM linked</small>}</td><td>{prescription.doctor_name ?? '—'}</td><td>{prescription.prescription_number}</td><td>{prescription.medicine_summary}</td><td>{prescription.prescribed_on}</td></tr>)}{!prescriptions.length && <tr><td colSpan={5}>No prescriptions saved yet.</td></tr>}</tbody></table></div>
                        </div>
                        <div className="panel">
                            <div className="section-title">Payments and B2B exchange</div>
                            <p className="muted">Payment records are stored locally for demonstration. Exchange listings provide the foundation for pharmacy-to-pharmacy stock requests without changing current stock.</p>
                            <div className="table-scroll"><table className="data-table"><thead><tr><th>Payment reference</th><th>Invoice</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead><tbody>{payments.slice(0, 8).map((payment) => <tr key={payment.id}><td>{payment.reference}</td><td>{payment.invoice_number ?? 'Unallocated'}</td><td>₹{payment.amount.toLocaleString()}</td><td>{payment.method}</td><td>{payment.status}</td></tr>)}{!payments.length && <tr><td colSpan={5}>No payments recorded yet.</td></tr>}</tbody></table></div>
                            <p className="muted">{exchangeListings.length} open exchange listing(s) currently available.</p>
                        </div>
                    </section>
                )}

                {activeTab === 'departments' && dashboardData && (
                    <section className="workspace-grid single-column department-workspace">
                        <div className="panel">
                            <div className="panel-header">
                                <div><div className="section-title">Department stock</div><h3>Choose a department</h3><p className="muted">Open a department to see the medicines and quantities physically ready for use there. Stock is transferred by FEFO, not duplicated.</p></div>
                                <span className="recommendation">{departmentSummaries.length} departments</span>
                            </div>
                            <div className="department-card-grid">
                                {departmentSummaries.map((department) => (
                                    <button key={department.name} className={`department-card ${selectedDepartmentSummary?.name === department.name ? 'selected' : ''}`} onClick={() => setSelectedDepartment(department.name)}>
                                        <span className="department-card-icon">{department.name.slice(0, 1)}</span>
                                        <span><strong>{department.name}</strong><small>{department.floor} floor · Ext. {department.contact_extension}</small></span>
                                        <b>{department.medicineCount} medicines</b>
                                        <em>{department.totalQuantity} units ready</em>
                                    </button>
                                ))}
                            </div>
                        </div>
                        {selectedDepartmentSummary && (
                            <div className="panel department-detail-panel">
                                <div className="panel-header"><div><div className="section-title">Selected department</div><h3>{selectedDepartmentSummary.name}</h3><p className="muted">{selectedDepartmentSummary.floor} floor · Extension {selectedDepartmentSummary.contact_extension}</p></div><span className="recommendation">{selectedDepartmentSummary.totalQuantity} units ready</span></div>
                                {selectedDepartmentSummary.stock.length ? <div className="department-stock-grid">{selectedDepartmentSummary.stock.map((item) => {
                                    const batch = dashboardData.batches.find((entry) => entry.medicine_id === item.medicine_id && entry.batch_number === item.batch_number);
                                    const expired = !batch || new Date(`${batch.expiry_date}T00:00:00`) < new Date(new Date().toDateString());
                                    const quarantined = batch?.disposal_status !== 'active';
                                    const unavailable = expired || quarantined;
                                    return <article className="department-stock-card" key={item.id}><div><span className="section-title">{unavailable ? 'NOT AVAILABLE FOR USE' : 'READY TO USE'}</span><h3>{item.medicine_name}</h3><p>Batch {item.batch_number}</p></div><strong>{item.quantity}</strong><small>units · expires {batch?.expiry_date ?? 'not available'}</small>{expired && batch ? <button className="ghost danger" onClick={() => emailSupplierForReturn(batch)}>Email supplier for return</button> : unavailable ? <span className="ready-badge">Quarantined — collection workflow required</span> : <><span className="ready-badge">Available in department</span><button className="secondary inline" onClick={() => useDepartmentStock(item)} disabled={!canEdit}>Record medicine use</button></>}</article>;
                                })}</div> : <div className="department-empty"><strong>No medicine issued yet</strong><p>Use FEFO Dispensing, select {selectedDepartmentSummary.name}, and issue a batch to add ready-to-use stock here.</p><button className="primary inline" onClick={() => navigate('dispense')}>Open FEFO Dispensing</button></div>}
                            </div>
                        )}
                    </section>
                )}

                {activeTab === 'reference' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="panel storage-map-panel">
                            <div className="panel-header"><div><div className="section-title">Storage map</div><h3>Where medicines are stored</h3><p className="muted">Use the code on every batch to find its exact drawer, refrigerator, cabinet, or controlled store.</p></div></div>
                            <div className="storage-search">
                                <label className="field">
                                    <span>Find a medicine</span>
                                    <input
                                        type="search"
                                        value={storageSearch}
                                        onChange={(event) => setStorageSearch(event.target.value)}
                                        placeholder="Type medicine name, SKU, batch, or location"
                                    />
                                </label>
                                {storageSearch.trim() && <button className="secondary inline" onClick={() => setStorageSearch('')}>Clear search</button>}
                            </div>
                            <div className="storage-section-heading"><span>01</span><div><strong>Storage zones</strong><small>Classified by temperature and handling requirement.</small></div></div>
                            <div className="storage-zone-grid">
                                {Array.from(new Set(locations.map((location) => location.temperature_zone))).map((zone) => {
                                    const zoneLocations = locations.filter((location) => location.temperature_zone === zone);
                                    const zoneBatches = dashboardData.batches.filter((batch) => zoneLocations.some((location) => location.code === batch.location));
                                    return <article className="storage-zone-card" key={zone}><span className="storage-icon">{storageIcon(zone, zone)}</span><div><strong>{zone}</strong><small>{zoneLocations.length} station{zoneLocations.length !== 1 ? 's' : ''} · {zoneBatches.length} batch{zoneBatches.length !== 1 ? 'es' : ''}</small><p>{zoneLocations.map((location) => location.code).join(' · ')}</p></div></article>;
                                })}
                            </div>
                            <div className="storage-section-heading"><span>02</span><div><strong>Medicine location directory</strong><small>{storageSearch.trim() ? 'Showing matching medicine locations.' : 'Search the medicine name, then follow the highlighted location code.'}</small></div></div>
                            <div className="medicine-directory-grid">
                                {dashboardData.batches.filter((batch) => {
                                    const query = storageSearch.trim().toLowerCase();
                                    if (!query) return true;
                                    const location = locations.find((item) => item.code === batch.location);
                                    return `${batch.medicine_name ?? ''} ${batch.batch_number} ${batch.location} ${location?.name ?? ''}`.toLowerCase().includes(query);
                                }).map((batch) => {
                                    const location = locations.find((item) => item.code === batch.location);
                                    return <article className="medicine-location-card" key={batch.id}><span className="storage-icon">{storageIcon(location?.temperature_zone ?? '', location?.name ?? '')}</span><div><span className="storage-code">{batch.location}</span><strong>{batch.medicine_name}</strong><small>Batch {batch.batch_number} · {batch.quantity} available</small><p>{location ? `${location.name} — ${location.temperature_zone}` : 'Storage location needs to be assigned'}</p></div></article>;
                                })}
                                {dashboardData.batches.filter((batch) => {
                                    const query = storageSearch.trim().toLowerCase();
                                    if (!query) return false;
                                    const location = locations.find((item) => item.code === batch.location);
                                    return `${batch.medicine_name ?? ''} ${batch.batch_number} ${batch.location} ${location?.name ?? ''}`.toLowerCase().includes(query);
                                }).length === 0 && <div className="empty-state">No medicine, batch, SKU, or storage location matches “{storageSearch}”.</div>}
                            </div>
                            <div className="storage-section-heading"><span>03</span><div><strong>Storage station guide</strong><small>Use these stations to identify drawers, refrigerators, and controlled storage.</small></div></div>
                            <div className="storage-grid">
                                {locations.map((location) => (
                                    <article key={location.id} className="storage-card">
                                        <span className="storage-icon">{storageIcon(location.temperature_zone, location.name)}</span>
                                        <div><span className="storage-code">{location.code}</span><h3>{location.name}</h3><p>{location.temperature_zone} · {location.notes || 'Follow standard pharmacy storage protocol.'}</p></div>
                                    </article>
                                ))}
                            </div>
                        </div>
                    </section>
                )}

                {activeTab === 'users' && dashboardData && (
                    <section className="workspace-grid single-column">
                        <div className="panel">
                            <div className="panel-header">
                                <div>
                                    <div className="section-title">Users & Roles</div>
                                    <h3>Access policy for the demo system</h3>
                                </div>
                            </div>
                            <div className="role-grid">
                                <RoleCard title="Admin" description="Create, update, delete, view everything, and export reports." />
                                <RoleCard title="Pharmacist" description="Manage medicines, batches, stock movements, and alerts." />
                                <RoleCard title="Viewer" description="Restricted read-only access to high-level medicine safety signals." />
                            </div>
                            {currentUser.role === 'admin' && (
                                <>
                                    <div className="panel-header"><div><div className="section-title">Account management</div><h3>{userForm.id ? 'Edit account' : 'Create account'}</h3></div></div>
                                    <FormGrid>
                                        <Field label="Username" value={userForm.username} onChange={(value) => setUserForm((previous) => ({ ...previous, username: value }))} disabled={Boolean(userForm.id)} />
                                        <Field label="Full name" value={userForm.full_name} onChange={(value) => setUserForm((previous) => ({ ...previous, full_name: value }))} />
                                        <Field label="Alert email" value={userForm.email} onChange={(value) => setUserForm((previous) => ({ ...previous, email: value }))} type="email" />
                                        <Field label="Role" value={userForm.role} onChange={(value) => setUserForm((previous) => ({ ...previous, role: value }))} select options={[{ label: 'Admin', value: 'admin' }, { label: 'Pharmacist', value: 'pharmacist' }]} />
                                        <Field label={userForm.id ? 'New password (optional)' : 'Password'} value={userForm.password} onChange={(value) => setUserForm((previous) => ({ ...previous, password: value }))} type="password" />
                                    </FormGrid>
                                    <div className="action-row"><button className="primary inline" onClick={saveUser}>{userForm.id ? 'Update user' : 'Create user'}</button><button className="secondary inline" onClick={() => setUserForm({ username: '', full_name: '', email: '', role: 'pharmacist', password: '' })}>Reset</button></div>
                                </>
                            )}
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Username</th>
                                        <th>Full Name</th>
                                        <th>Alert Email</th>
                                        <th>Role</th>
                                        {currentUser.role === 'admin' && <th>Actions</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {(currentUser.role === 'admin' ? users : [currentUser]).map((user) => (
                                        <tr key={user.id}>
                                            <td>{user.username}</td>
                                            <td>{user.full_name}</td>
                                            <td>{user.email ?? 'Not set'}</td>
                                            <td>{displayRole(user.role)}</td>
                                            {currentUser.role === 'admin' && <td><div className="table-actions"><button className="ghost" onClick={() => setUserForm({ id: user.id, username: user.username, full_name: user.full_name, email: user.email ?? '', role: user.role, password: '' })}>Edit</button><button className="ghost danger" disabled={user.id === currentUser.id} onClick={() => deleteUser(user.id)}>Delete</button></div></td>}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </main>
        </div>
    );
}

function StatCard({ label, value, tone }: { label: string; value: number | string; tone: 'blue' | 'gold' | 'teal' | 'red' }) {
    return (
        <article className={`stat-card ${tone}`}>
            <span>{label}</span>
            <strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong>
        </article>
    );
}

function RoleCard({ title, description }: { title: string; description: string }) {
    return (
        <article className="role-card">
            <strong>{title}</strong>
            <p>{description}</p>
        </article>
    );
}

function ActionCard({ title, description, action, onClick }: { title: string; description: string; action: string; onClick: () => void }) {
    return <article className="role-card action-card"><strong>{title}</strong><p>{description}</p><button className="card-link" onClick={onClick}>{action} <span>→</span></button></article>;
}

function displayRole(role: string) {
    return role === 'pharmacist' ? 'Pharmacy Officer' : 'Pharmacy Administrator';
}

function storageIcon(temperatureZone: string, name: string) {
    const label = `${temperatureZone} ${name}`.toLowerCase();
    if (label.includes('cold') || label.includes('refriger') || label.includes('2-8')) return '❄';
    if (label.includes('controlled') || label.includes('lock')) return '◈';
    if (label.includes('drawer')) return '▤';
    return '▣';
}

function Field({
    label,
    value,
    onChange,
    disabled,
    type = 'text',
    textarea = false,
    select = false,
    options = [],
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    type?: string;
    textarea?: boolean;
    select?: boolean;
    options?: { label: string; value: string; disabled?: boolean }[];
}) {
    return (
        <label className="field">
            <span>{label}</span>
            {select ? (
                <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
                    <option value="">Select one</option>
                    {options.map((option) => (
                        <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
                    ))}
                </select>
            ) : textarea ? (
                <textarea value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} rows={3} />
            ) : (
                <input type={type} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled || label.includes('Unit price')} />
            )}
        </label>
    );
}

function FormGrid({ children }: { children: ReactNode }) {
    return <div className="form-grid">{children}</div>;
}
