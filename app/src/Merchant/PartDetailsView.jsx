import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function PartDetailsView({ currentUser }) {
  const { partId } = useParams();
  const navigate = useNavigate();

  const [partDetails, setPartDetails] = useState(null);
  const [originalRequestId, setOriginalRequestId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    if (!partId) {
      setError("Part ID is missing.");
      setLoading(false);
      return;
    }

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const partDocRef = doc(db, "harvestedParts", partId);
        const partSnap = await getDoc(partDocRef);
        if (partSnap.exists()) {
          if (partSnap.data().merchantId !== currentUser.uid) {
            setError("You are not authorized to view this item.");
            setPartDetails(null);
          } else {
            setPartDetails({ id: partSnap.id, ...partSnap.data() });
          }
        } else {
          setError("Part not found in inventory.");
        }
      } catch (err) {
        console.error("Error fetching part details:", err);
        setError("Failed to load part details: " + err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [partId, currentUser.uid]);

  useEffect(() => {
    if (partDetails?.originalDeviceId) {
      const fetchInventoryItem = async () => {
        try {
          const inventoryDocRef = doc(db, "inventory", partDetails.originalDeviceId);
          const inventorySnap = await getDoc(inventoryDocRef);
          if (inventorySnap.exists()) {
            setOriginalRequestId(inventorySnap.data().originalRequestId);
          } else {
            console.warn(`Source inventory item ${partDetails.originalDeviceId} not found for part ${partId}.`);
          }
        } catch (err) {
          console.error(`Error fetching source inventory for part ${partId}:`, err);
        }
      };
      fetchInventoryItem();
    }
  }, [partDetails, partId]);

  const handleOpenModal = () => {
    if (!partDetails) return;
    setPrice('');
    setDescription(partDetails.notes || `This is a ${partDetails.condition} ${partDetails.partType} from a ${partDetails.originalDeviceModel}.`);
    setActionError('');
    setActionSuccess('');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleListPartSubmit = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');

    if (!price || parseFloat(price) <= 0) {
      setActionError('Please enter a valid price.');
      return;
    }
    if (!description) {
      setActionError('A description is required.');
      return;
    }

    setSubmitting(true);

    try {
      const batch = writeBatch(db);
      const newListingRef = doc(collection(db, "deviceListings"));
      
      const listingData = {
        sellerId: currentUser.uid,
        sellerName: currentUser.name,
        listingType: 'b2c_part',
        partType: partDetails.partType,
        sourceDevice: partDetails.originalDeviceModel,
        condition: partDetails.condition,
        description: description,
        askingPrice: parseFloat(price),
        imageUrls: partDetails.imageUrl ? [partDetails.imageUrl] : [],
        status: 'available',
        sourcePartId: partDetails.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(newListingRef, listingData);

      const partDocRef = doc(db, "harvestedParts", partDetails.id);
      batch.update(partDocRef, {
        status: 'listed',
        listingId: newListingRef.id
      });

      await batch.commit();
      
      setPartDetails(prev => ({...prev, status: 'listed', listingId: newListingRef.id}));
      setActionSuccess('Part listed successfully!');
      setTimeout(() => {
        handleCloseModal();
        navigate(`/app/b2c-listing-details/${newListingRef.id}`);
      }, 1500);

    } catch (err) {
      console.error("Error listing part:", err);
      setActionError(`Failed to list part: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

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
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'parts' } })} className="btn btn-link">Back to Inventory</button>
      </div>
    );
  }

  if (!partDetails) {
    return (
      <div className="alert alert-warning">
        Part details not found.
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'parts' } })} className="btn btn-link">Back to Inventory</button>
      </div>
    );
  }

  const getStatusBadge = (status) => {
    const s = status || 'in_stock';
    const statusMap = { 'in_stock': 'success', 'listed': 'success', 'sold': 'secondary', 'on_hold': 'warning', 'used_in_repair': 'secondary' };
    return <span className={`badge bg-${statusMap[s] || 'primary'}`}>{s.replace(/_/g, ' ')}</span>;
  };

  return (
    <>
      <div>
        <button onClick={() => navigate('/app/inventory', { state: { activeTab: 'parts' } })} className="btn btn-outline-secondary mb-3">
          <i className="bi bi-arrow-left me-2"></i>Back to Inventory
        </button>

        <div className="card">
          <div className="card-header">
            <h4 className="mb-0">Part Details</h4>
          </div>
          <div className="card-body">
            <div className="row">
              {partDetails.imageUrl && (
                <div className="col-md-4 text-center">
                  <img src={partDetails.imageUrl} alt={partDetails.partType} className="img-fluid rounded mb-3" style={{ maxHeight: '300px', objectFit: 'contain' }} />
                </div>
              )}
              <div className={`col-md-${partDetails.imageUrl ? '8' : '12'}`}>
                <h3>{partDetails.partType}</h3>
                <p><strong>Status:</strong> {getStatusBadge(partDetails.status)}</p>
                <p><strong>Condition:</strong> {partDetails.condition}</p>
                <p><strong>Source Device:</strong>
                    <button className="btn btn-link p-0 ps-1" onClick={() => navigate(`/app/inventory-details/${partDetails.originalDeviceId}`)} disabled={!partDetails.originalDeviceId}>
                        {partDetails.originalDeviceModel}
                    </button>
                </p>
                <p><small className="text-muted"><strong>Harvested On:</strong> {partDetails.harvestedAt?.toDate().toLocaleString()}</small></p>
                {partDetails.notes && <p className="mt-3"><strong>Notes:</strong><br/>{partDetails.notes}</p>}
                
                <hr />
                <h5>Part History</h5>
                <p>
                  <strong>Original Purchase Transaction:</strong>
                  {originalRequestId ?
                    <button className="btn btn-link p-0 ps-1" onClick={() => navigate(`/app/service-request-details/${originalRequestId}`)}>
                      View Source Transaction
                    </button>
                    : <span className="text-muted ps-1">N/A</span>
                  }
                </p>
              </div>
            </div>

            <hr />

            <div className="mt-3">
                <h5>Actions</h5>
                {partDetails.status === 'in_stock' && (
                <button className="btn btn-success" onClick={handleOpenModal}>
                    <i className="bi bi-tag-fill me-2"></i>List Part for Sale
                </button>
                )}
                {partDetails.status === 'listed' && (
                <button className="btn btn-primary" onClick={() => navigate(`/app/b2c-listing-details/${partDetails.listingId}`)}>
                    <i className="bi bi-shop me-2"></i>View Marketplace Listing
                </button>
                )}
                {partDetails.status === 'on_hold' && (
                <div className="alert alert-warning">This part has an order in progress. View the transaction for details.</div>
                )}
                {(partDetails.status === 'on_hold' || partDetails.status === 'sold') && partDetails.saleServiceRequestId && (
                <button className="btn btn-info" onClick={() => navigate(`/app/service-request-details/${partDetails.saleServiceRequestId}`)}>
                    <i className="bi bi-receipt me-2"></i>View Part Sale Transaction
                </button>
                )}
                {partDetails.status === 'sold' && !partDetails.saleServiceRequestId && (
                <div className="alert alert-secondary">Part is sold.</div>
                )}
                {partDetails.status === 'used_in_repair' && (
                    <div className="alert alert-info">This part was used to repair another device in your inventory.</div>
                )}
            </div>
          </div>
        </div>
      </div>

      {isModalOpen && (
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form onSubmit={handleListPartSubmit}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">List Part for Sale</h5>
                  <button type="button" className="btn-close" onClick={handleCloseModal} aria-label="Close"></button>
                </div>
                <div className="modal-body">
                  {actionError && <div className="alert alert-danger">{actionError}</div>}
                  {actionSuccess && <div className="alert alert-success">{actionSuccess}</div>}
                  
                  <h6>{partDetails.partType}</h6>
                  <p className="text-muted">From: {partDetails.originalDeviceModel} | Condition: {partDetails.condition}</p>

                  <div className="mb-3">
                    <label htmlFor="price" className="form-label">Sale Price (PHP)</label>
                    <input type="number" className="form-control" id="price" value={price} onChange={(e) => setPrice(e.target.value)} required min="1" />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="description" className="form-label">Listing Description</label>
                    <textarea className="form-control" id="description" rows="4" value={description} onChange={(e) => setDescription(e.target.value)} required></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                  <button type="submit" className="btn btn-success" disabled={submitting}>
                    {submitting ? <><span className="spinner-border spinner-border-sm me-2"></span>Listing...</> : 'Confirm & List Part'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {isModalOpen && <div className="modal-backdrop fade show"></div>}
    </>
  );
}

export default PartDetailsView;