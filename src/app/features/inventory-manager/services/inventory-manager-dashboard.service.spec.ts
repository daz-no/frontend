import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TtlCacheService } from '../../../core/services/ttl-cache.service';
import {
  InventoryManagerDashboardService,
  ReceiveInventoryInput,
  normalizeInventoryDashboard,
} from './inventory-manager-dashboard.service';

describe('normalizeInventoryDashboard', () => {
  it('preserves complete live dashboard data', () => {
    const data = normalizeInventoryDashboard({
      managerName: 'Inventory Manager',
      currentDate: new Date('2026-08-24T00:00:00.000Z'),
      status: 'Live',
      stats: {
        materialReservations: { total: 3, subStats: [{ label: 'Pending', value: 2 }] },
        dispatchQueue: { total: 4, subStats: [] },
        assetHealth: { total: 5, subStats: [] },
        stockAlerts: { total: 6, subStats: [] },
      },
      recentActivity: [],
      reorderList: [],
      procurementWorkflow: {
        awaitingManager: 3,
        awaitingFinanceApproval: 1,
        readyToIssue: 2,
        readyToReceive: 4,
        awaitingReceiptReconciliation: 1,
        breakdown: {
          awaitingManager: { purchaseRequests: 2, receiptAuthorizations: 1 },
          readyToReceive: { purchaseOrders: 3, receiptAuthorizations: 1 },
        },
      },
    });

    expect(data.stats.materialReservations.total).toBe(3);
    expect(data.procurementWorkflow.readyToReceive).toBe(4);
    expect(data.procurementWorkflow.awaitingFinanceApproval).toBe(1);
    expect(data.procurementWorkflow.breakdown.awaitingManager.receiptAuthorizations).toBe(1);
  });

  it('fills every nested collection and procurement count in an incomplete HTTP-200 fallback', () => {
    const data = normalizeInventoryDashboard({ status: 'Offline', stats: {} as never });

    expect(data.recentActivity).toEqual([]);
    expect(data.reorderList).toEqual([]);
    expect(data.logistics).toEqual([]);
    expect(data.stats.stockAlerts).toEqual({ total: 0, subStats: [] });
    expect(data.procurementWorkflow.readyToReceive).toBe(0);
    expect(data.procurementWorkflow.awaitingReceiptReconciliation).toBe(0);
  });

  it('preserves and normalizes logistics rows', () => {
    const data = normalizeInventoryDashboard({
      logistics: [
        {
          orderId: 'ORD-101',
          customer: 'Test Customer',
          status: 'to-pack',
          courier: 'DHL',
          trackId: 'DHL-1234',
        },
      ],
    });

    expect(data.logistics.length).toBe(1);
    expect(data.logistics[0].orderId).toBe('ORD-101');
    expect(data.logistics[0].status).toBe('to-pack');
    expect(data.logistics[0].courier).toBe('DHL');
  });

  it('defaults missing procurement workflow fields to zero rather than guessing', () => {
    const data = normalizeInventoryDashboard({
      procurementWorkflow: { awaitingManager: 1 } as never,
    });

    expect(data.procurementWorkflow.awaitingManager).toBe(1);
    expect(data.procurementWorkflow.readyToReceive).toBe(0);
    expect(data.procurementWorkflow.awaitingReceiptReconciliation).toBe(0);
    expect(data.procurementWorkflow.awaitingFinanceApproval).toBe(0);
    expect(data.procurementWorkflow.readyToIssue).toBe(0);
  });

  it('safely normalizes null, undefined, or malformed responses', () => {
    const data = normalizeInventoryDashboard(null);

    expect(data.managerName).toBe('Manager');
    expect(data.status).toBe('Offline');
    expect(data.stats.materialReservations.total).toBe(0);
    expect(data.stats.stockAlerts.subStats).toEqual([]);
    expect(data.recentActivity).toEqual([]);
    expect(data.reorderList).toEqual([]);
    expect(data.procurementWorkflow.readyToReceive).toBe(0);
  });

  it('normalizes valid empty dashboard response preserving operational status', () => {
    const data = normalizeInventoryDashboard({
      managerName: 'Manager',
      currentDate: new Date('2026-08-24T00:00:00.000Z'),
      status: 'Operational',
      stats: {
        materialReservations: { total: 0, subStats: [] },
        dispatchQueue: { total: 0, subStats: [] },
        assetHealth: { total: 0, subStats: [] },
        stockAlerts: { total: 0, subStats: [] },
      },
      recentActivity: [],
      reorderList: [],
      procurementWorkflow: {
        awaitingManager: 0,
        awaitingFinanceApproval: 0,
        readyToIssue: 0,
        readyToReceive: 0,
        awaitingReceiptReconciliation: 0,
        breakdown: {
          awaitingManager: { purchaseRequests: 0, receiptAuthorizations: 0 },
          readyToReceive: { purchaseOrders: 0, receiptAuthorizations: 0 },
        },
      },
    });

    expect(data.status).toBe('Operational');
    expect(data.stats.materialReservations.total).toBe(0);
    expect(data.reorderList).toEqual([]);
  });
});

describe('InventoryManagerDashboardService HTTP contract', () => {
  let service: InventoryManagerDashboardService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/inventory`;

  let cache: TtlCacheService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        InventoryManagerDashboardService,
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(InventoryManagerDashboardService);
    http = TestBed.inject(HttpTestingController);
    cache = TestBed.inject(TtlCacheService);
    cache.clearAll();
  });

  afterEach(() => {
    cache.clearAll();
    http.verify();
    jasmine.clock().uninstall();
  });

  it('requests and hydrates the dashboard DTO', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-08-24T12:30:00.000Z'));
    let result: ReturnType<typeof normalizeInventoryDashboard> | undefined;

    service.getDashboard().subscribe((value) => (result = value));
    const request = http.expectOne(`${baseUrl}/dashboard`);
    expect(request.request.method).toBe('GET');
    request.flush({
      managerName: 'Inventory Manager',
      currentDate: '2026-08-24T00:00:00.000Z',
      status: 'Live',
      stats: {
        materialReservations: { total: 1, subStats: [] },
        dispatchQueue: { total: 2, subStats: [] },
        assetHealth: { total: 3, subStats: [] },
        stockAlerts: { total: 4, subStats: [] },
      },
      recentActivity: [{
        id: 'activity-1', type: 'request', title: 'Request created', description: 'Fixture',
        timestamp: '2026-08-24T12:00:00.000Z',
      }],
      reorderList: [],
      procurementWorkflow: {
        awaitingManager: 1,
        awaitingFinanceApproval: 2,
        readyToIssue: 3,
        readyToReceive: 4,
        awaitingReceiptReconciliation: 5,
        breakdown: {
          awaitingManager: { purchaseRequests: 1, receiptAuthorizations: 0 },
          readyToReceive: { purchaseOrders: 3, receiptAuthorizations: 1 },
        },
      },
    });

    expect(result?.currentDate).toEqual(new Date('2026-08-24T00:00:00.000Z'));
    expect(result?.recentActivity[0].timestamp).toEqual(new Date('2026-08-24T12:00:00.000Z'));
    expect(result?.recentActivity[0].timeAgo).toBe('30m ago');
  });

  it('propagates HTTP 503 INVENTORY_DASHBOARD_UNAVAILABLE failure to subscriber', () => {
    let errorResponse: any;

    service.getDashboard().subscribe({
      next: () => fail('expected request to fail with 503'),
      error: (err) => (errorResponse = err),
    });

    const request = http.expectOne(`${baseUrl}/dashboard`);
    expect(request.request.method).toBe('GET');
    request.flush(
      { code: 'INVENTORY_DASHBOARD_UNAVAILABLE', message: 'Inventory dashboard is currently unavailable' },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(errorResponse.status).toBe(503);
    expect(errorResponse.error.code).toBe('INVENTORY_DASHBOARD_UNAVAILABLE');
    expect(errorResponse.error.message).toBe('Inventory dashboard is currently unavailable');
  });

  it('uses the exact read-only inventory and procurement endpoints', () => {
    const reads: Array<[string, () => void]> = [
      ['/list', () => service.getInventory().subscribe()],
      ['/locations', () => service.getLocations().subscribe()],
      ['/item/item-1', () => service.getItem('item-1').subscribe()],
      ['/suppliers', () => service.getSuppliers().subscribe()],
      ['/procurements', () => service.getProcurements().subscribe()],
      ['/receipt-discrepancies', () => service.getReceiptDiscrepancies().subscribe()],
      ['/order-requests', () => service.getOrderRequests().subscribe()],
      ['/returns-summary', () => service.getReturnsSummary().subscribe()],
      ['/leftover-returns', () => service.getLeftoverReturns().subscribe()],
      ['/rma-cases', () => service.getRmaCases().subscribe()],
      ['/quarantine', () => service.getQuarantineItems().subscribe()],
    ];

    for (const [path, invoke] of reads) {
      invoke();
      const request = http.expectOne(`${baseUrl}${path}`);
      expect(request.request.method).withContext(path).toBe('GET');
      expect(request.request.params.keys()).withContext(path).toEqual([]);
      request.flush(path === '/returns-summary' ? {} : []);
    }
  });

  it('uses exact catalog, supplier, and receipt write contracts', () => {
    const update = { name: 'Updated Compressor', reorderLevel: 4 };
    service.updateItem('item-1', update as never).subscribe();
    let request = http.expectOne(`${baseUrl}/item/item-1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(update);
    request.flush({});

    const item = { sku: 'COMP-1', name: 'Compressor' };
    service.addItem(item as never).subscribe();
    request = http.expectOne(`${baseUrl}/item`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(item);
    request.flush({});

    service.addSupplier('Summit Cooling').subscribe();
    request = http.expectOne(`${baseUrl}/suppliers`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Summit Cooling' });
    request.flush({});

    const receipt: ReceiveInventoryInput = {
      receiptMode: 'PO', orderRequestId: 'order-1', orderLineId: 'line-1', quantity: 2,
      acceptedQuantity: 2, damagedQuantity: 0, missingQuantity: 0,
      sourceDocumentNumber: 'INV-1', receivedDate: '2026-09-02', condition: 'Good',
      location: 'Central Warehouse', binLocation: 'General Storage', unitCost: 100,
      receiptEventId: 'event-1', serialNumbers: [], damagedSerialNumbers: [],
    };
    service.receiveInventory(receipt).subscribe();
    request = http.expectOne(`${baseUrl}/receipts`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(receipt);
    request.flush({ item: {}, procurement: {} });
  });

  it('omits an absent receipt-authorization filter and serializes a supplied status', () => {
    service.getReceiptAuthorizations().subscribe();
    let request = http.expectOne(`${baseUrl}/receipt-authorizations`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('status')).toBeFalse();
    request.flush([]);

    service.getReceiptAuthorizations('approved').subscribe();
    request = http.expectOne(`${baseUrl}/receipt-authorizations?status=approved`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe('approved');
    request.flush([]);

    const payload = {
      nonPoReason: 'EMERGENCY_REPAIR', authorizedQuantity: 2, unitCost: 500,
      explanation: 'Urgent repair', sourceDocumentNumber: 'Q-1', supplierId: 'supplier-1',
    };
    service.createReceiptAuthorization(payload).subscribe();
    request = http.expectOne(`${baseUrl}/receipt-authorizations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({});
  });

  it('hydrates activity timestamps and relative time', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-08-24T13:00:00.000Z'));
    let timestamp: Date | undefined;
    let timeAgo: string | undefined;

    service.getActivityLog().subscribe((items) => {
      timestamp = items[0].timestamp;
      timeAgo = items[0].timeAgo;
    });
    const request = http.expectOne(`${baseUrl}/activity`);
    expect(request.request.method).toBe('GET');
    request.flush([{
      id: 'activity-1', type: 'grn', title: 'Goods received', description: 'Fixture',
      timestamp: '2026-08-24T11:00:00.000Z',
    }]);

    expect(timestamp).toEqual(new Date('2026-08-24T11:00:00.000Z'));
    expect(timeAgo).toBe('2h ago');
  });

  it('uses exact returns, RMA, and quarantine mutation contracts', () => {
    const cases: Array<[string, string, unknown, () => void]> = [
      ['/leftover-returns', 'POST', { jobId: 'JOB-1', quantityReturned: 2 }, () =>
        service.createLeftoverReturn({ jobId: 'JOB-1', quantityReturned: 2 }).subscribe()],
      ['/rma-cases', 'POST', { serialNumber: 'TAG-1', faultDescription: 'No power' }, () =>
        service.createRmaCase({ serialNumber: 'TAG-1', faultDescription: 'No power' }).subscribe()],
      ['/rma-cases/RMA-1', 'PATCH', { status: 'under-review' }, () =>
        service.updateRmaCase('RMA-1', { status: 'under-review' }).subscribe()],
      ['/quarantine', 'POST', { itemName: 'Damaged filter', quantity: 1, reason: 'Cracked' }, () =>
        service.createQuarantineItem({ itemName: 'Damaged filter', quantity: 1, reason: 'Cracked' }).subscribe()],
      ['/quarantine/QZ-1/dispose', 'PATCH', {}, () => service.disposeQuarantineItem('QZ-1').subscribe()],
    ];

    for (const [path, method, body, invoke] of cases) {
      invoke();
      const request = http.expectOne(`${baseUrl}${path}`);
      expect(request.request.method).withContext(path).toBe(method);
      expect(request.request.body).withContext(path).toEqual(body);
      request.flush({});
    }
  });

  it('serves a second getDashboard within TTL from cache, issuing no second HTTP request', () => {
    const mockData = {
      managerName: 'Cached Manager',
      currentDate: '2026-08-24T00:00:00.000Z',
      status: 'Live',
      stats: {
        materialReservations: { total: 0, subStats: [] },
        dispatchQueue: { total: 0, subStats: [] },
        assetHealth: { total: 0, subStats: [] },
        stockAlerts: { total: 0, subStats: [] },
      },
      recentActivity: [],
      reorderList: [],
      procurementWorkflow: {
        awaitingManager: 0,
        awaitingFinanceApproval: 0,
        readyToIssue: 0,
        readyToReceive: 0,
        awaitingReceiptReconciliation: 0,
        breakdown: {
          awaitingManager: { purchaseRequests: 0, receiptAuthorizations: 0 },
          readyToReceive: { purchaseOrders: 0, receiptAuthorizations: 0 },
        },
      },
      logistics: [],
    };

    service.getDashboard().subscribe();
    http.expectOne(`${baseUrl}/dashboard`).flush(mockData);

    let secondResult: ReturnType<typeof normalizeInventoryDashboard> | undefined;
    service.getDashboard().subscribe((data) => (secondResult = data));
    http.expectNone(`${baseUrl}/dashboard`);

    expect(secondResult?.managerName).toBe('Cached Manager');
  });

  it('force: true always bypasses cache and issues fresh HTTP request', () => {
    const mockData = {
      managerName: 'Cached Manager',
      currentDate: '2026-08-24T00:00:00.000Z',
      status: 'Live',
      stats: {
        materialReservations: { total: 0, subStats: [] },
        dispatchQueue: { total: 0, subStats: [] },
        assetHealth: { total: 0, subStats: [] },
        stockAlerts: { total: 0, subStats: [] },
      },
      recentActivity: [],
      reorderList: [],
      procurementWorkflow: {
        awaitingManager: 0,
        awaitingFinanceApproval: 0,
        readyToIssue: 0,
        readyToReceive: 0,
        awaitingReceiptReconciliation: 0,
        breakdown: {
          awaitingManager: { purchaseRequests: 0, receiptAuthorizations: 0 },
          readyToReceive: { purchaseOrders: 0, receiptAuthorizations: 0 },
        },
      },
      logistics: [],
    };

    service.getDashboard().subscribe();
    http.expectOne(`${baseUrl}/dashboard`).flush(mockData);

    let freshResult: ReturnType<typeof normalizeInventoryDashboard> | undefined;
    service.getDashboard({ force: true }).subscribe((data) => (freshResult = data));
    const request = http.expectOne(`${baseUrl}/dashboard`);
    expect(request.request.method).toBe('GET');
    request.flush({ ...mockData, managerName: 'Fresh Manager' });

    expect(freshResult?.managerName).toBe('Fresh Manager');
  });

  it('write mutations invalidate the cache so subsequent reads trigger network requests', () => {
    service.getInventory().subscribe();
    http.expectOne(`${baseUrl}/list`).flush([]);

    // Should be cached now
    service.getInventory().subscribe();
    http.expectNone(`${baseUrl}/list`);

    // Perform mutation
    service.addItem({ sku: 'NEW-1', name: 'New Item' } as never).subscribe();
    http.expectOne(`${baseUrl}/item`).flush({ _id: '1', sku: 'NEW-1', name: 'New Item' });

    // Cache should be invalidated, triggering fresh HTTP request
    let reloaded = false;
    service.getInventory().subscribe(() => { reloaded = true; });
    http.expectOne(`${baseUrl}/list`).flush([]);
    expect(reloaded).toBeTrue();
  });
});
