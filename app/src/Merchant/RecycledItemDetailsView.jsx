import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function RecycledItemDetailsView({ currentUser }) {
  const { recycledItemId } = useParams();
  const navigate = useNavigate();

  const [itemDetails, setItemDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!recycledItemId) {
      setError("Recycled Item ID is missing.");
      setLoading(false);
      return;
    }

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const itemDocRef = doc(db, "recyclingBin", recycledItemId);
        const itemSnap = await getDoc(itemDocRef);
        if (itemSnap.exists()) {
          if (itemSnap.data().merchantId !== currentUser.uid) {
            setError("You are not authorized to view this item.");
            setItemDetails(null);
          } else {
            const data = { id: itemSnap.id, ...itemSnap.data() };
            if (data.originalDeviceId && !data.originalRequestId) {
                const inventoryDocRef = doc(db, "inventory", data.originalDeviceId);
                const inventorySnap = await getDoc(inventoryDocRef);
                if (inventorySnap.exists()) {
                    data.originalRequestId = inventorySnap.data().originalRequestId;
                }
            }
            setItemDetails(data);
          }
        } else {
          setError("Recycled item not found.");
        }
      } catch (err) {
        console.error("Error fetching recycled item details:", err);
        setError("Failed to load item details: " + err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [recycledItemId, currentUser.uid]);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}>
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading details...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger">
        {error}
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'recycled' } })} className="btn btn-link">Back to Inventory</button>
      </div>
    );
  }

  if (!itemDetails) {
    return (
      <div className="alert alert-warning">
        Recycled item details not found.
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'recycled' } })} className="btn btn-link">Back to Inventory</button>
      </div>
    );
  }

  const getStatusBadge = (status) => {
    const s = status || 'available';
    const statusMap = { 'available': 'success', 'in_lot': 'warning', 'sold': 'secondary' };
    return <span className={`badge bg-${statusMap[s] || 'info'}`}>{s.replace(/_/g, ' ')}</span>;
  };

  return (
    <>
      <div>
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'recycled' } })} className="btn btn-outline-secondary mb-3">
          <i className="bi bi-arrow-left me-2"></i>Back to Recycling Bin
        </button>

        <div className="card">
          <div className="card-header">
            <h4 className="mb-0">Recycled Item Details</h4>
          </div>
          <div className="card-body">
            <div className="row">
              {itemDetails.imageUrl && (
                <div className="col-md-4 text-center">
                  <img src={itemDetails.imageUrl} alt={itemDetails.description || itemDetails.partType} className="img-fluid rounded mb-3" style={{ maxHeight: '300px', objectFit: 'contain' }} />
                </div>
              )}
              <div className={`col-md-${itemDetails.imageUrl ? '8' : '12'}`}>
                <h3>{itemDetails.description || itemDetails.partType}</h3>
                <p><strong>Status:</strong> {getStatusBadge(itemDetails.status)}</p>
                <p><strong>Condition:</strong> {itemDetails.condition || 'N/A'}</p>
                {itemDetails.weight && <p><strong>Weight:</strong> {itemDetails.weight}g</p>}
                <p><small className="text-muted"><strong>Discarded On:</strong> {itemDetails.discardedAt?.toDate().toLocaleString()}</small></p>
                {itemDetails.notes && <p className="mt-3"><strong>Notes:</strong><br/>{itemDetails.notes}</p>}
                
                <hr />
                <h5>Item History</h5>
                <p>
                  <strong>Source Device:</strong>
                  {itemDetails.originalDeviceId ?
                    <button className="btn btn-link p-0 ps-1" onClick={() => navigate(`/app/inventory-details/${itemDetails.originalDeviceId}`)}>
                        {itemDetails.originalDeviceModel || 'View Source Device'}
                    </button>
                    : <span className="text-muted ps-1">Manual Entry / Direct Add</span>
                  }
                </p>
                {itemDetails.originalRequestId && (
                    <p>
                      <strong>Original Purchase Transaction:</strong>
                      <button className="btn btn-link p-0 ps-1" onClick={() => navigate(`/app/service-request-details/${itemDetails.originalRequestId}`)}>
                        View Source Transaction
                      </button>
                    </p>
                )}
                {itemDetails.lotId && (
                    <p>
                      <strong>Disposal Lot:</strong>
                      <button className="btn btn-link p-0 ps-1" onClick={() => navigate(`/app/disposal-request/${itemDetails.lotId}`)}>
                        View Lot Details
                      </button>
                    </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default RecycledItemDetailsView;