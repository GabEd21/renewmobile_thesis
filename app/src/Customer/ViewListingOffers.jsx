import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, query, where, orderBy, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function ViewListingOffers({ currentUser }) {
  const { listingId } = useParams();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [counterOfferModalOpen, setCounterOfferModalOpen] = useState(false);
  const [selectedOfferForCounter, setSelectedOfferForCounter] = useState(null);
  const [counterAmount, setCounterAmount] = useState('');
  const [counterMessage, setCounterMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!listingId) {
      setError("Listing ID is missing.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    const listingDocRef = doc(db, "deviceListings", listingId);
    const unsubscribeListing = onSnapshot(listingDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const listingData = { id: docSnap.id, ...docSnap.data() };
        if (listingData.sellerId !== currentUser.uid) {
          setError("You are not authorized to view this page.");
          setListing(null);
        } else {
          setListing(listingData);
        }
      } else {
        setError("Listing not found.");
      }
    }, (err) => {
      console.error("Error fetching listing details:", err);
      setError("Failed to load listing details.");
    });

    const serviceRequestsColRef = collection(db, "serviceRequests");
    const q = query(
      serviceRequestsColRef,
      where("relatedListingId", "==", listingId),
      where("requestType", "==", "merchant_device_purchase_offer"),
      orderBy("createdAt", "desc")
    );
    const unsubscribeOffers = onSnapshot(q, (snapshot) => {
      const fetchedOffers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOffers(fetchedOffers);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching offers (service requests):", err);
      setError("Failed to load offers.");
      setLoading(false);
    });

    return () => {
      unsubscribeListing();
      unsubscribeOffers();
    };
  }, [listingId, currentUser.uid]);
  
  const clearMessages = () => {
      setActionError('');
      setActionSuccess('');
  }

  const handleOfferResponse = async (offer, accept) => {
    clearMessages();
    if (!window.confirm(`Are you sure you want to ${accept ? 'accept' : 'reject'} this offer?`)) return;

    setIsSubmitting(true);
    const batch = writeBatch(db);
    const offerDocRef = doc(db, "serviceRequests", offer.id);
    const listingDocRef = doc(db, "deviceListings", listingId);

    const newStatus = accept ? 'customer_accepted_merchant_offer' : 'customer_rejected_merchant_offer';
    const logMessage = `Customer ${accept ? 'accepted' : 'rejected'} the offer of PHP ${offer.merchantOfferAmount.toLocaleString()}.`;
    
    batch.update(offerDocRef, {
        status: newStatus,
        updatedAt: serverTimestamp()
    });

    if (accept) {
        batch.update(listingDocRef, { status: 'on_hold' });
    }

    const logColRef = collection(offerDocRef, "activityLogs");
    batch.set(doc(logColRef), {
        timestamp: serverTimestamp(),
        message: logMessage,
        user: { name: currentUser.name, uid: currentUser.uid }
    });

    const notifColRef = collection(db, "notifications");
    batch.set(doc(notifColRef), {
        userId: offer.merchantId,
        message: `${currentUser.name} ${accept ? 'accepted' : 'rejected'} your offer for the listing: ${listing.brand} ${listing.model}.`,
        link: `/app/service-request-details/${offer.id}`,
        isRead: false,
        timestamp: serverTimestamp()
    });

    try {
        await batch.commit();
        setActionSuccess(`Offer successfully ${accept ? 'accepted' : 'rejected'}.`);
    } catch (err) {
        console.error("Error responding to offer:", err);
        setActionError(`Failed to respond to offer: ${err.message}`);
    } finally {
        setIsSubmitting(false);
    }
  };

  const openCounterOfferModal = (offer) => {
    clearMessages();
    setSelectedOfferForCounter(offer);
    setCounterAmount('');
    setCounterMessage('');
    setCounterOfferModalOpen(true);
  };

  const handleCounterOfferSubmit = async (e) => {
    e.preventDefault();
    clearMessages();
    if (!counterAmount || parseFloat(counterAmount) <= 0) {
        setActionError("Please enter a valid counter-offer amount.");
        return;
    }
    setIsSubmitting(true);

    const batch = writeBatch(db);
    const offerDocRef = doc(db, "serviceRequests", selectedOfferForCounter.id);

    batch.update(offerDocRef, {
        customerCounterOfferAmount: parseFloat(counterAmount),
        customerCounterOfferMessage: counterMessage.trim(),
        status: 'pending_merchant_review',
        updatedAt: serverTimestamp()
    });

    const logColRef = collection(offerDocRef, "activityLogs");
    batch.set(doc(logColRef), {
        timestamp: serverTimestamp(),
        message: `Customer made a counter-offer of PHP ${parseFloat(counterAmount).toLocaleString()}. Message: ${counterMessage.trim() || 'N/A'}`,
        user: { name: currentUser.name, uid: currentUser.uid }
    });

    const notifColRef = collection(db, "notifications");
    batch.set(doc(notifColRef), {
        userId: selectedOfferForCounter.merchantId,
        message: `${currentUser.name} made a counter-offer for your offer on: ${listing.brand} ${listing.model}.`,
        link: `/app/service-request-details/${selectedOfferForCounter.id}`,
        isRead: false,
        timestamp: serverTimestamp()
    });

    try {
        await batch.commit();
        setActionSuccess("Counter-offer sent successfully.");
        setCounterOfferModalOpen(false);
        setSelectedOfferForCounter(null);
    } catch (err) {
        console.error("Error sending counter-offer:", err);
        setActionError(`Failed to send counter-offer: ${err.message}`);
    } finally {
        setIsSubmitting(false);
    }
  };


  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  if (error) return <div className="alert alert-danger">{error} <button onClick={() => navigate('/app/my-listings')} className="btn btn-link">Back to listings</button></div>;
  if (!listing) return <div className="alert alert-warning">Listing data not available or you are not authorized. <button onClick={() => navigate('/app/my-listings')} className="btn btn-link">Back to listings</button></div>;
  
  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status?.includes('pending_customer_review') || status === 'pending_customer_final_review') badgeClass = 'warning';
    else if (status?.includes('pending_merchant_review')) badgeClass = 'info text-dark';
    else if (status?.includes('accepted')) badgeClass = 'primary';
    else if (status === 'completed') badgeClass = 'success';
    else if (status?.includes('rejected') || status?.includes('cancelled')) badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass} text-capitalize`}>{status.replace(/_/g, ' ')}</span>;
  };


  return (
    <div>
      <button onClick={() => navigate('/app/my-listings')} className="btn btn-outline-secondary mb-3">
        <i className="bi bi-arrow-left me-2"></i>Back to My Listings
      </button>
      <div className="card mb-4 shadow-sm">
        <div className="card-header d-flex justify-content-between align-items-center">
          <h4 className="mb-0">Listing: {listing.brand} {listing.model}</h4>
           <span className={`badge bg-${listing.status === 'available' ? 'success' : (listing.status === 'on_hold' ? 'warning' : 'secondary')} text-capitalize`}>{listing.status.replace(/_/g, ' ')}</span>
        </div>
        <div className="card-body">
            {actionError && <div className="alert alert-danger">{actionError}</div>}
            {actionSuccess && <div className="alert alert-success">{actionSuccess}</div>}
            <p><strong>Condition:</strong> <span className="text-capitalize">{listing.condition?.replace(/_/g, ' ')}</span></p>
            {listing.askingPrice && <p><strong>Asking Price:</strong> <strong>PHP {listing.askingPrice.toLocaleString()}</strong></p>}
        </div>
      </div>

      <div className="card shadow-sm">
        <div className="card-header">
          <h5 className="mb-0"><i className="bi bi-tags-fill me-2"></i>Offers Received</h5>
        </div>
        <div className="card-body">
          {listing.status !== 'available' && <div className="alert alert-info">This listing is no longer available for new offers as a deal is in progress or it has been sold.</div>}
          {offers.length === 0 && <p className="text-muted">No offers received yet.</p>}
          
          <div className="list-group">
            {offers.map(offer => (
              <div key={offer.id} className="list-group-item list-group-item-action flex-column align-items-start mb-2 border rounded">
                <div className="d-flex w-100 justify-content-between">
                  <h6 className="mb-1">Offer from: <strong>{offer.merchantName || 'Merchant'}</strong></h6>
                  {getStatusBadge(offer.status)}
                </div>
                <p className="mb-1 fs-5"><strong>PHP {offer.merchantOfferAmount?.toLocaleString()}</strong></p>
                {offer.merchantOfferMessage && <p className="mb-1 fst-italic">"{offer.merchantOfferMessage}"</p>}
                <small className="text-muted">Received: {offer.createdAt?.toDate().toLocaleString()}</small>
                
                {offer.status === 'pending_customer_review' && listing.status === 'available' && (
                    <div className="mt-3 d-flex flex-wrap gap-2">
                        <button className="btn btn-success btn-sm" onClick={() => handleOfferResponse(offer, true)} disabled={isSubmitting}><i className="bi bi-check-lg me-1"></i>Accept</button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleOfferResponse(offer, false)} disabled={isSubmitting}><i className="bi bi-x-lg me-1"></i>Reject</button>
                        <button className="btn btn-warning btn-sm" onClick={() => openCounterOfferModal(offer)} disabled={isSubmitting}><i className="bi bi-arrow-left-right me-1"></i>Counter-Offer</button>
                    </div>
                )}
                 {offer.status === 'pending_merchant_review' && (
                    <div className="mt-3 p-2 bg-light-info rounded">
                        <p className="mb-1"><strong>Your Counter-Offer: PHP {offer.customerCounterOfferAmount?.toLocaleString()}</strong></p>
                        <p className="mb-0 fst-italic"><small>Awaiting merchant response.</small></p>
                    </div>
                )}
                {offer.status === 'pending_customer_final_review' && (
                    <div className="mt-3 p-2 bg-light-warning rounded">
                        <p className="mb-1"><strong>Merchant's Final Offer: PHP {offer.merchantCounterOfferAmount?.toLocaleString()}</strong></p>
                        <p className="mb-0 fst-italic"><small>Awaiting your final response.</small></p>
                    </div>
                )}
                <div className="mt-3">
                  <button className="btn btn-sm btn-outline-primary" onClick={() => navigate(`/app/service-request-details/${offer.id}`)}>
                    <i className="bi bi-box-arrow-in-right me-2"></i>Go to Transaction
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {counterOfferModalOpen && selectedOfferForCounter && (
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form onSubmit={handleCounterOfferSubmit}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Make a Counter-Offer</h5>
                  <button type="button" className="btn-close" onClick={() => setCounterOfferModalOpen(false)} disabled={isSubmitting}></button>
                </div>
                <div className="modal-body">
                  {actionError && <div className="alert alert-danger">{actionError}</div>}
                  <p>Original offer from {selectedOfferForCounter.merchantName} is <strong>PHP {selectedOfferForCounter.merchantOfferAmount.toLocaleString()}</strong>.</p>
                  <div className="mb-3">
                    <label htmlFor="counterAmount" className="form-label">Your Counter-Offer Amount (PHP)</label>
                    <input type="number" className="form-control" id="counterAmount" value={counterAmount} onChange={(e) => setCounterAmount(e.target.value)} required min="1" step="0.01" />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="counterMessage" className="form-label">Message to Merchant (Optional)</label>
                    <textarea className="form-control" id="counterMessage" rows="2" value={counterMessage} onChange={(e) => setCounterMessage(e.target.value)}></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setCounterOfferModalOpen(false)} disabled={isSubmitting}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Submitting...' : 'Submit Counter-Offer'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {counterOfferModalOpen && <div className="modal-backdrop fade show"></div>}
    </div>
  );
}

export default ViewListingOffers;