import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function SalesDashboard({ currentUser }) {
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  
  const [filteredSales, setFilteredSales] = useState([]);
  const [filteredPurchases, setFilteredPurchases] = useState([]);

  const [salesFilters, setSalesFilters] = useState({ keyword: '', type: '' });
  const [purchaseFilters, setPurchaseFilters] = useState({ keyword: '' });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [totalEarnings, setTotalEarnings] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);

  useEffect(() => {
    if (!currentUser?.uid) {
        setLoading(false);
        return;
    }

    setLoading(true);
    setError('');

    const inventoryQuery = query(
      collection(db, "inventory"),
      where("merchantId", "==", currentUser.uid)
    );
    const unsubscribePurchases = onSnapshot(inventoryQuery, (snapshot) => {
      const fetchedPurchases = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPurchases(fetchedPurchases);
    }, (err) => {
      console.error("Error fetching purchases (inventory):", err);
      setError(prev => prev + " Failed to load purchase data.");
    });

    const salesQuery = query(
      collection(db, "serviceRequests"),
      where("merchantId", "==", currentUser.uid),
      where("status", "==", "completed")
    );
    const unsubscribeSales = onSnapshot(salesQuery, (snapshot) => {
      const fetchedSales = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSales(fetchedSales);
    }, (err) => {
      console.error("Error fetching sales (service requests):", err);
      setError(prev => prev + " Failed to load sales data.");
    });
    
    const timer = setTimeout(() => setLoading(false), 1500);

    return () => {
      clearTimeout(timer);
      unsubscribePurchases();
      unsubscribeSales();
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    let salesResult = sales.filter(s => ['b2c_purchase_request', 'fix_with_parts', 'fix_no_parts'].includes(s.requestType));
    if (salesFilters.keyword) {
        const k = salesFilters.keyword.toLowerCase();
        salesResult = salesResult.filter(s =>
            s.customerName?.toLowerCase().includes(k) ||
            s.deviceBrand?.toLowerCase().includes(k) ||
            s.deviceModel?.toLowerCase().includes(k)
        );
    }
    if (salesFilters.type) {
        salesResult = salesResult.filter(s => {
            if (salesFilters.type === 'device_sale') return s.requestType === 'b2c_purchase_request';
            if (salesFilters.type === 'repair_service') return ['fix_with_parts', 'fix_no_parts'].includes(s.requestType);
            return false;
        });
    }
    setFilteredSales(salesResult);
    const total = salesResult.reduce((acc, req) => {
        if (req.requestType === 'b2c_purchase_request') return acc + (req.totalAmount || 0);
        if (['fix_with_parts', 'fix_no_parts'].includes(req.requestType)) return acc + (req.quoteAmount || 0);
        return acc;
    }, 0);
    setTotalEarnings(total);
  }, [sales, salesFilters]);

  useEffect(() => {
    let purchaseResult = purchases.filter(p => p.purchasePrice > 0);
    if (purchaseFilters.keyword) {
        const k = purchaseFilters.keyword.toLowerCase();
        purchaseResult = purchaseResult.filter(p =>
            p.deviceBrand?.toLowerCase().includes(k) ||
            p.deviceModel?.toLowerCase().includes(k)
        );
    }
    setFilteredPurchases(purchaseResult);
    const total = purchaseResult.reduce((acc, item) => acc + (item.purchasePrice || 0), 0);
    setTotalExpenses(total);
  }, [purchases, purchaseFilters]);

  const salesFilterFields = [
      { name: 'keyword', label: 'Keyword', placeholder: 'Search by customer or device...' },
      { name: 'type', label: 'Transaction Type', type: 'select', options: [
          { value: 'device_sale', label: 'Device Sale' },
          { value: 'repair_service', label: 'Repair Service' }
      ]}
  ];
  const purchaseFilterFields = [
      { name: 'keyword', label: 'Device Brand/Model', placeholder: 'e.g., Apple iPhone 11' }
  ];

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading sales data...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }
  
  const netProfit = totalEarnings - totalExpenses;

  return (
    <div className="card">
      <div className="card-header">
        <h4><i className="bi bi-graph-up me-2"></i>Sales & Profitability</h4>
      </div>
      <div className="card-body">
        <p className="text-muted">Metrics below are calculated based on the currently applied filters.</p>
        <div className="row text-center mb-4 g-3">
          <div className="col-md-4">
            <div className="card bg-success-subtle h-100">
              <div className="card-body">
                <i className="bi bi-arrow-up-circle-fill text-success" style={{fontSize: "2.5rem"}}></i>
                <h5 className="card-title mt-2">Total Earnings</h5>
                <p className="card-text fs-4 fw-bold">PHP {totalEarnings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card bg-danger-subtle h-100">
              <div className="card-body">
                <i className="bi bi-arrow-down-circle-fill text-danger" style={{fontSize: "2.5rem"}}></i>
                <h5 className="card-title mt-2">Total Expenses</h5>
                <p className="card-text fs-4 fw-bold">PHP {totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className={`card ${netProfit >= 0 ? 'bg-primary-subtle' : 'bg-warning-subtle'} h-100`}>
              <div className="card-body">
                <i className={`bi ${netProfit >= 0 ? 'bi-wallet2 text-primary' : 'bi-exclamation-triangle-fill text-warning'}`} style={{fontSize: "2.5rem"}}></i>
                <h5 className="card-title mt-2">Net Profit</h5>
                <p className="card-text fs-4 fw-bold">PHP {netProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </div>
        </div>
        
        <hr />

        <div className="row g-4 mt-1">
          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header">
                <h5><i className="bi bi-cash-coin me-2"></i>Earnings Breakdown</h5>
              </div>
              <div className="card-body">
                <SearchFilter fields={salesFilterFields} onFilterChange={setSalesFilters} initialFilters={salesFilters} />
                {filteredSales.length === 0 ? <p className="text-muted text-center mt-3">No completed sales or services match your criteria.</p> : (
                    <div className="table-responsive mt-2">
                        <table className="table table-sm table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Type</th>
                                    <th>Details</th>
                                    <th className="text-end">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredSales.map(sale => {
                                    let amount = 0;
                                    let type = '';
                                    if (sale.requestType === 'b2c_purchase_request') {
                                        amount = sale.totalAmount || 0;
                                        type = 'Device Sale';
                                    } else if (['fix_with_parts', 'fix_no_parts'].includes(sale.requestType)) {
                                        amount = sale.quoteAmount || 0;
                                        type = 'Repair Service';
                                    }
                                    
                                    return (
                                        <tr key={sale.id}>
                                            <td><small>{sale.updatedAt?.toDate().toLocaleDateString()}</small></td>
                                            <td><span className="badge bg-success">{type}</span></td>
                                            <td><small>{sale.customerName} - {sale.deviceBrand} {sale.deviceModel}</small></td>
                                            <td className="text-end fw-bold">{amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header">
                <h5><i className="bi bi-receipt me-2"></i>Expenses Breakdown</h5>
              </div>
              <div className="card-body">
                <SearchFilter fields={purchaseFilterFields} onFilterChange={setPurchaseFilters} initialFilters={purchaseFilters} />
                {filteredPurchases.length === 0 ? <p className="text-muted text-center mt-3">No device purchases match your criteria.</p> : (
                    <div className="table-responsive mt-2">
                        <table className="table table-sm table-hover align-middle">
                             <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Device</th>
                                    <th className="text-end">Cost</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPurchases.map(purchase => (
                                    <tr key={purchase.id}>
                                        <td><small>{purchase.purchaseDate?.toDate().toLocaleDateString()}</small></td>
                                        <td><small>{purchase.deviceBrand} {purchase.deviceModel}</small></td>
                                        <td className="text-end fw-bold">{(purchase.purchasePrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default SalesDashboard;