import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';

const calculateDaysInStock = (purchaseDate) => {
  if (!purchaseDate?.toDate) return 'N/A';
  const diffTime = Math.abs(new Date() - purchaseDate.toDate());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

function InventoryAgingReport({ currentUser }) {
  const navigate = useNavigate();
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentUser?.uid) return;
    setLoading(true);

    const inventoryQuery = query(
      collection(db, 'inventory'),
      where('merchantId', '==', currentUser.uid),
      orderBy('purchaseDate', 'asc') // Oldest items first
    );

    const unsubscribe = onSnapshot(inventoryQuery, (snapshot) => {
      const items = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        daysInStock: calculateDaysInStock(doc.data().purchaseDate)
      }));
      setInventory(items);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching inventory for aging report:", err);
      setError("Failed to load inventory data.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser.uid]);

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading report...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <h4 className="mb-0">Inventory Aging Report</h4>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => navigate('/app/inventory')}>
          <i className="bi bi-arrow-left me-1"></i> Back to Inventory
        </button>
      </div>
      <div className="card-body">
        {inventory.length === 0 ? (
          <div className="alert alert-info">Your inventory is currently empty.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover table-sm align-middle">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>Purchase Date</th>
                  <th className="text-center">Days In Stock</th>
                  <th className="text-end">Purchase Price (PHP)</th>
                  <th className="text-center">Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {inventory.map(item => (
                  <tr key={item.id} className={item.daysInStock > 90 ? 'table-warning' : item.daysInStock > 30 ? '' : ''}>
                    <td>
                      <div className="d-flex align-items-center">
                        <img src={item.imageUrls?.[0] || 'https://via.placeholder.com/100'} alt="device" className="me-3 rounded" style={{ width: '50px', height: '50px', objectFit: 'cover' }} />
                        <div>
                          <strong>{item.deviceBrand} {item.deviceModel}</strong>
                          <br />
                          <small className="text-muted">{item.id}</small>
                        </div>
                      </div>
                    </td>
                    <td>{item.purchaseDate?.toDate().toLocaleDateString()}</td>
                    <td className="text-center fs-5 fw-bold">{item.daysInStock}</td>
                    <td className="text-end">{item.purchasePrice?.toLocaleString() || 'N/A'}</td>
                    <td className="text-center">
                      <span className={`badge bg-${item.status === 'in_stock' ? 'primary' : 'success'}`}>{item.status.replace(/_/g, ' ')}</span>
                    </td>
                    <td className="text-end">
                      <button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/inventory-details/${item.id}`)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="card-footer">
        <small className="text-muted">
          <i className="bi bi-info-circle-fill me-1"></i> Items are automatically highlighted in <span className="text-warning">yellow</span> if they have been in stock for over 90 days.
        </small>
      </div>
    </div>
  );
}

export default InventoryAgingReport;