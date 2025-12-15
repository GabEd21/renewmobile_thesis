import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy, doc, addDoc, serverTimestamp, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function BrowseDeviceListings({ currentUser }) {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', condition: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedListingForOffer, setSelectedListingForOffer] = useState(null);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const [offerError, setOfferError] = useState('');
  const [offerSuccess, setOfferSuccess] = useState('');


  useEffect(() => {
    setLoading(true);
    setError('');

    const listingsColRef = collection(db, "deviceListings");
    const q = query(
      listingsColRef,
      where("status", "==", "available"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedListings = [];
      snapshot.forEach(doc => {
        if (doc.data().sellerId !== currentUser.uid) {
          fetchedListings.push({ id: doc.id, ...doc.data() });
        }
      });
      setListings(fetchedListings);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching device listings:", err);
      setError("Failed to load device listings.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser.uid]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  useEffect(() => {
    let result = listings;
    if (filters.keyword) {
      const lowerKeyword = filters.keyword.toLowerCase();
      result = result.filter(l =>
        (l.brand && l.brand.toLowerCase().includes(lowerKeyword)) ||
        (l.model && l.model.toLowerCase().includes(lowerKeyword)) ||
        (l.sellerName && l.sellerName.toLowerCase().includes(lowerKeyword))
      );
    }
    if (filters.condition) {
      result = result.filter(l => l.condition === filters.condition);
    }
    setFilteredListings(result);
  }, [listings, filters]);

  const getConditionBadge = (condition) => {
    switch (condition) {
      case 'new': return <span className="badge bg-success">New</span>;
      case 'used_like_new': return <span className="badge bg-primary">Used - Like New</span>;
      case 'used_good': return <span className="badge bg-info text-dark">Used - Good</span>;
      case 'used_fair': return <span className="badge bg-warning text-dark">Used - Fair</span>;
      case 'for_parts': return <span className="badge bg-danger">For Parts</span>;
      default: return <span className="badge bg-secondary">{condition.replace(/_/g, ' ')}</span>;
    }
  };

  const filterFields = [
    { name: 'keyword', label: 'Brand, Model, or Seller', placeholder: 'e.g. Samsung or S21' },
    {
      name: 'condition',
      label: 'Condition',
      type: 'select',
      options: [
        { value: 'new', label: 'New' },
        { value: 'used_like_new', label: 'Used - Like New' },
        { value: 'used_good', label: 'Used - Good' },
        { value: 'used_fair', label: 'Used - Fair' },
        { value: 'for_parts', label: 'For Parts/Not Working' },
      ]
    }
  ];

  const handleMakeOffer = (listing) => {
    setSelectedListingForOffer(listing);
    setOfferAmount('');
    setOfferMessage('');
    setOfferError('');
    setOfferSuccess('');
  };

  const submitOffer = async (e) => {
    e.preventDefault();
    if (!selectedListingForOffer || !offerAmount || parseFloat(offerAmount) <= 0) {
      setOfferError("Please enter a valid offer amount.");
      return;
    }
    setOfferSubmitting(true);
    setOfferError('');
    setOfferSuccess('');

    try {
      const batch = writeBatch(db);
      const serviceRequestsColRef = collection(db, "serviceRequests");
      const newServiceRequestRef = doc(serviceRequestsColRef);
      
      let customerEmail = null;
      try {
        const customerDocRef = doc(db, "users", selectedListingForOffer.sellerId);
        const customerSnap = await getDoc(customerDocRef);
        if (customerSnap.exists()) {
          customerEmail = customerSnap.data().email;
        }
      } catch (userFetchError) {
        console.warn("Could not fetch customer email for service request:", userFetchError);
      }

      const serviceRequestData = {
        merchantId: currentUser.uid,
        merchantName: currentUser.name,
        merchantEmail: currentUser.email,
        customerId: selectedListingForOffer.sellerId,
        customerName: selectedListingForOffer.sellerName,
        customerEmail: customerEmail,
        requestType: 'merchant_device_purchase_offer',
        deviceBrand: selectedListingForOffer.brand,
        deviceModel: selectedListingForOffer.model,
        conditionDescription: `Condition: ${selectedListingForOffer.condition.replace(/_/g, ' ')}. Description: ${selectedListingForOffer.description || 'N/A'}`,
        imageUrls: selectedListingForOffer.imageUrls || [],
        merchantOfferAmount: parseFloat(offerAmount),
        merchantOfferMessage: offerMessage.trim() || null,
        status: 'pending_customer_review',
        relatedListingId: selectedListingForOffer.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(newServiceRequestRef, serviceRequestData);

      const notificationRef = doc(collection(db, "notifications"));
      batch.set(notificationRef, {
          userId: selectedListingForOffer.sellerId,
          message: `${currentUser.name} has made an offer of PHP ${parseFloat(offerAmount).toLocaleString()} for your listing: ${selectedListingForOffer.brand} ${selectedListingForOffer.model}.`,
          link: `/app/service-request-details/${newServiceRequestRef.id}`,
          isRead: false,
          timestamp: serverTimestamp()
      });

      const logColRef = collection(newServiceRequestRef, "activityLogs");
      batch.set(doc(logColRef), {
          timestamp: serverTimestamp(),
          message: `Offer of PHP ${parseFloat(offerAmount).toLocaleString()} made by merchant ${currentUser.name}.`,
          user: { name: currentUser.name, uid: currentUser.uid }
      });

      await batch.commit();
      
      setOfferSuccess("Your offer has been sent to the customer for review! You will be redirected.");
      setTimeout(() => {
        setSelectedListingForOffer(null);
        navigate('/app/my-offers');
      }, 2000);
    } catch (err) {
      console.error("Error creating service request from offer:", err);
      setOfferError(`Failed to send offer: ${err.message}`);
    } finally {
      setOfferSubmitting(false);
    }
  };


  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading available devices...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4><i className="bi bi-phone-flip me-2"></i>Browse Consumer Device Listings</h4>
      </div>
      <div className="card-body">
        <SearchFilter fields={filterFields} onFilterChange={handleFilterChange} initialFilters={filters} />
        <hr/>
        {filteredListings.length === 0 ? (
            <div className="text-center p-5">
                <i className="bi bi-exclamation-triangle-fill fs-1 text-warning"></i>
                <h5 className="mt-3">No Listings Found</h5>
                <p className="text-muted">{listings.length > 0 ? "No listings match your current filters." : "No devices currently listed for sale by consumers."}</p>
            </div>
        ) : (
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 row-cols-xl-4 g-4">
            {filteredListings.map(listing => (
              <div key={listing.id} className="col">
                <div className="card h-100 shadow-sm">
                  <div className="bg-light text-center p-2">
                    <img src={listing.imageUrls?.[0] || 'https://via.placeholder.com/200x200.png?text=No+Image'} className="card-img-top" alt={`${listing.brand} ${listing.model}`} style={{ height: '200px', width: 'auto', maxWidth:'100%', objectFit: 'contain' }}/>
                  </div>
                  <div className="card-body d-flex flex-column pb-2">
                    <h5 className="card-title">{listing.brand} {listing.model}</h5>
                    <div className="d-flex justify-content-between align-items-center my-2">
                      {getConditionBadge(listing.condition)}
                      {listing.askingPrice && <strong className="text-primary fs-5">PHP {listing.askingPrice.toLocaleString()}</strong>}
                    </div>
                    <p className="card-text text-muted text-truncate" style={{maxHeight: '3em'}}>{listing.description || 'No description provided.'}</p>
                    <div className="mt-auto">
                      <p className="card-text"><small className="text-muted">Seller: {listing.sellerName}</small></p>
                      <p className="card-text"><small className="text-muted">Listed: {listing.createdAt?.toDate().toLocaleDateString()}</small></p>
                    </div>
                  </div>
                  <div className="card-footer bg-white border-0 p-2">
                    <div className="d-grid">
                      <button className="btn btn-primary" onClick={() => handleMakeOffer(listing)}>
                        <i className="bi bi-tag-fill me-2"></i>Make Offer
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedListingForOffer && (
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form onSubmit={submitOffer}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Make an Offer</h5>
                  <button type="button" className="btn-close" onClick={() => setSelectedListingForOffer(null)} disabled={offerSubmitting}></button>
                </div>
                <div className="modal-body">
                  {offerError && <div className="alert alert-danger">{offerError}</div>}
                  {offerSuccess && <div className="alert alert-success">{offerSuccess}</div>}
                  
                  <div className="d-flex align-items-center mb-3 p-2 bg-light rounded">
                    <img src={selectedListingForOffer.imageUrls?.[0] || 'https://via.placeholder.com/80'} alt="device" style={{width: '60px', height: '60px', objectFit: 'cover', borderRadius: '0.25rem'}} />
                    <div className="ms-3">
                      <h6 className="mb-0">{selectedListingForOffer.brand} {selectedListingForOffer.model}</h6>
                      <small className="text-muted">Seller: {selectedListingForOffer.sellerName}</small>
                    </div>
                  </div>

                  {selectedListingForOffer.askingPrice && <p className="text-muted">Seller's Asking Price: <strong>PHP {selectedListingForOffer.askingPrice.toLocaleString()}</strong></p>}
                  
                  <div className="mb-3">
                    <label htmlFor="offerAmount" className="form-label">Your Offer Amount (PHP)</label>
                    <input
                      type="number"
                      className="form-control"
                      id="offerAmount"
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                      required
                      min="1"
                      disabled={offerSubmitting || offerSuccess}
                    />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="offerMessage" className="form-label">Message to Seller (Optional)</label>
                    <textarea
                      className="form-control"
                      id="offerMessage"
                      rows="2"
                      value={offerMessage}
                      onChange={(e) => setOfferMessage(e.target.value)}
                      disabled={offerSubmitting || offerSuccess}
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setSelectedListingForOffer(null)} disabled={offerSubmitting}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={offerSubmitting || offerSuccess}>
                    {offerSubmitting ? <><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Submitting...</> : 'Submit Offer'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {selectedListingForOffer && <div className="modal-backdrop fade show"></div>}

    </div>
  );
}

export default BrowseDeviceListings;