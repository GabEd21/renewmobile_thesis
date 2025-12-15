import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, addDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';

function B2CListingDetailsView({ currentUser }) {
  const { listingId } = useParams();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  
  // Order Form State
  const [recipientName, setRecipientName] = useState(currentUser.name);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('');
  
  const deliveryFees = {
    'meet-up': 0,
    'local-delivery': 100,
    'national-delivery': 150
  };

  useEffect(() => {
    if (!listingId) {
      setError("Listing ID is missing.");
      setLoading(false);
      return;
    }

    const fetchListing = async () => {
      setLoading(true);
      setError('');
      const listingDocRef = doc(db, "deviceListings", listingId);
      try {
        const docSnap = await getDoc(listingDocRef);
        if (docSnap.exists() && ['b2c_refurbished', 'b2c_part'].includes(docSnap.data().listingType)) {
          setListing({ id: docSnap.id, ...docSnap.data() });
        } else {
          setError("Device listing not found or is not a valid B2C listing.");
        }
      } catch (err) {
        console.error("Error fetching B2C listing:", err);
        setError("Failed to load listing details.");
      } finally {
        setLoading(false);
      }
    };

    fetchListing();
  }, [listingId]);

  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    setOrderError('');
    if (!recipientName || !deliveryAddress || !contactNumber || !deliveryMethod) {
      setOrderError("Please fill in all required delivery fields.");
      return;
    }
    setOrderSubmitting(true);

    try {
        const batch = writeBatch(db);
        const serviceRequestsColRef = collection(db, "serviceRequests");
        const newRequestRef = doc(serviceRequestsColRef);

        const deliveryFee = deliveryFees[deliveryMethod];
        const totalAmount = (listing.askingPrice || 0) + deliveryFee;

        const requestDetails = listing.listingType === 'b2c_part'
            ? { deviceBrand: listing.partType, deviceModel: `(Part from: ${listing.sourceDevice || 'N/A'})` }
            : { deviceBrand: listing.brand, deviceModel: listing.model };

        batch.set(newRequestRef, {
            customerId: currentUser.uid,
            customerName: currentUser.name,
            customerEmail: currentUser.email,
            merchantId: listing.sellerId,
            merchantName: listing.sellerName,
            requestType: 'b2c_purchase_request',
            relatedListingId: listing.id,
            imageUrls: listing.imageUrls || [],
            ...requestDetails,
            price: listing.askingPrice,
            deliveryFee: deliveryFee,
            totalAmount: totalAmount,
            recipientName,
            deliveryAddress,
            contactNumber,
            deliveryMethod,
            paymentProofImageUrl: null,
            status: 'pending_payment',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        const notificationRef = doc(collection(db, "notifications"));
        const notificationMessage = listing.listingType === 'b2c_part'
            ? `${currentUser.name} placed an order for your part: ${listing.partType}.`
            : `${currentUser.name} placed an order for your device: ${listing.brand} ${listing.model}.`;
        
        batch.set(notificationRef, {
            userId: listing.sellerId,
            message: notificationMessage,
            link: `/app/service-request-details/${newRequestRef.id}`,
            isRead: false,
            timestamp: serverTimestamp()
        });

        const logColRef = collection(newRequestRef, "activityLogs");
        batch.set(doc(logColRef), {
            timestamp: serverTimestamp(),
            message: `Order placed by ${currentUser.name}.`,
            user: { name: currentUser.name, uid: currentUser.uid }
        });

        const listingDocRef = doc(db, "deviceListings", listingId);
        batch.update(listingDocRef, { status: 'on_hold' });

        if (listing.listingType === 'b2c_part' && listing.sourcePartId) {
            const partDocRef = doc(db, "harvestedParts", listing.sourcePartId);
            batch.update(partDocRef, { status: 'on_hold', saleServiceRequestId: newRequestRef.id });
        }

        await batch.commit();
        navigate(`/app/service-request-details/${newRequestRef.id}`);

    } catch (err) {
        console.error("Error placing order:", err);
        setOrderError(`Failed to place order: ${err.message}`);
    } finally {
        setOrderSubmitting(false);
    }
  };

  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  if (error) return <div className="alert alert-danger">{error} <button onClick={() => navigate('/app/browse-b2c-listings')} className="btn btn-link">Back to listings</button></div>;
  if (!listing) return <div className="alert alert-warning">Listing data not available. <button onClick={() => navigate('/app/browse-b2c-listings')} className="btn btn-link">Back to listings</button></div>;

  const totalAmount = listing.askingPrice + (deliveryFees[deliveryMethod] || 0);

  return (
    <div>
      <button onClick={() => navigate('/app/browse-b2c-listings')} className="btn btn-outline-secondary mb-3">
        <i className="bi bi-arrow-left me-1"></i> Back to Devices
      </button>

      <div className="card">
        <div className="card-header">
          <h4>
            {listing.listingType === 'b2c_part'
              ? <><i className="bi bi-motherboard me-2"></i>{listing.partType}</>
              : <><i className="bi bi-phone me-2"></i>{`${listing.brand} ${listing.model}`}</>
            }
          </h4>
        </div>
        <div className="card-body">
            <div className="row">
                <div className="col-md-6">
                    {listing.imageUrls && listing.imageUrls.length > 0 ? (
                        <div id="listingCarousel" className="carousel slide" data-bs-ride="carousel">
                            <div className="carousel-inner rounded">
                                {listing.imageUrls.map((url, index) => (
                                    <div key={index} className={`carousel-item ${index === 0 ? 'active' : ''}`}>
                                        <img src={url} className="d-block w-100" alt={listing.listingType === 'b2c_part' ? listing.partType : `Device view ${index + 1}`} style={{maxHeight: '400px', objectFit: 'contain'}} />
                                    </div>
                                ))}
                            </div>
                            {listing.imageUrls.length > 1 && (
                                <>
                                <button className="carousel-control-prev" type="button" data-bs-target="#listingCarousel" data-bs-slide="prev">
                                    <span className="carousel-control-prev-icon" aria-hidden="true"></span>
                                    <span className="visually-hidden">Previous</span>
                                </button>
                                <button className="carousel-control-next" type="button" data-bs-target="#listingCarousel" data-bs-slide="next">
                                    <span className="carousel-control-next-icon" aria-hidden="true"></span>
                                    <span className="visually-hidden">Next</span>
                                </button>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="d-flex justify-content-center align-items-center bg-light rounded" style={{ height: '400px' }}>
                            <i className="bi bi-image-alt fs-1 text-muted"></i>
                        </div>
                    )}
                </div>
                <div className="col-md-6">
                    <h5 className="border-bottom pb-2 mb-3">Item Details</h5>
                    <p><i className="bi bi-shop me-2 text-muted"></i><strong>Sold by:</strong> {listing.sellerName}</p>
                    <p><i className="bi bi-gem me-2 text-muted"></i><strong>Condition:</strong> <span className="badge bg-info text-dark">{listing.condition?.replace(/_/g, ' ')}</span></p>
                    {listing.cosmeticGrade && <p><i className="bi bi-award-fill me-2 text-muted"></i><strong>Cosmetic Grade:</strong> {listing.cosmeticGrade}</p>}
                    {listing.listingType === 'b2c_part' && listing.sourceDevice && (
                        <p><i className="bi bi-cpu me-2 text-muted"></i><strong>Original Source:</strong> {listing.sourceDevice}</p>
                    )}
                    <p><i className="bi bi-check-circle me-2 text-muted"></i><strong>Status:</strong> <span className={`badge bg-${listing.status === 'available' ? 'success' : 'warning'}`}>{listing.status.replace(/_/g, ' ')}</span></p>
                    <hr/>
                    <div className="text-end">
                        <span className="text-muted">Price</span>
                        <p className="display-5 fw-bold text-success">PHP {listing.askingPrice?.toLocaleString()}</p>
                    </div>
                    <div className="mt-3 p-3 bg-light rounded">
                        <h5><i className="bi bi-card-text me-2"></i>Description</h5>
                        <p style={{whiteSpace: 'pre-wrap'}}>{listing.description || 'No description provided.'}</p>
                    </div>
                    {listing.qaChecklist && (
                        <div className="mt-3 p-3 bg-light rounded border">
                            <h5 className="mb-3"><i className="bi bi-check2-all me-2 text-success"></i>Quality Assurance Checklist</h5>
                            <div className="row">
                                {Object.entries(listing.qaChecklist).map(([key, value]) => (
                                    <div key={key} className="col-sm-6 mb-2">
                                        <i className={`bi ${value ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} me-2`}></i>
                                        <span className="text-capitalize">{key.replace(/_/g, ' ')}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {listing.status === 'available' && !showOrderForm && (
                        <div className="d-grid mt-3">
                            <button className="btn btn-primary btn-lg" onClick={() => setShowOrderForm(true)}><i className="bi bi-cart-plus-fill me-2"></i>Buy Now</button>
                        </div>
                    )}
                </div>
            </div>

            {showOrderForm && listing.status === 'available' && (
                <div className="mt-4 pt-4 border-top">
                    <h3><i className="bi bi-box-seam me-2"></i>Place Your Order</h3>
                    <form onSubmit={handleOrderSubmit}>
                        {orderError && <div className="alert alert-danger">{orderError}</div>}
                        
                        <h5 className="mt-4"><i className="bi bi-person-fill me-2"></i>1. Delivery Information</h5>
                        <div className="row g-3 mb-3">
                            <div className="col-md-6"><label className="form-label">Recipient Name</label><input type="text" className="form-control" value={recipientName} onChange={e => setRecipientName(e.target.value)} required /></div>
                            <div className="col-md-6"><label className="form-label">Contact Number</label><input type="tel" className="form-control" value={contactNumber} onChange={e => setContactNumber(e.target.value)} required /></div>
                            <div className="col-12"><label className="form-label">Delivery Address</label><textarea className="form-control" value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} required></textarea></div>
                        </div>

                        <h5><i className="bi bi-truck me-2"></i>2. Delivery Method</h5>
                        <div className="mb-3">
                            <div className="form-check"><input type="radio" className="form-check-input" name="delivery" id="meetup" value="meet-up" onChange={e => setDeliveryMethod(e.target.value)} required /><label htmlFor="meetup" className="form-check-label">Meet-up at Store (No Fee)</label></div>
                            <div className="form-check"><input type="radio" className="form-check-input" name="delivery" id="local" value="local-delivery" onChange={e => setDeliveryMethod(e.target.value)} required /><label htmlFor="local" className="form-check-label">Local Delivery (+ PHP {deliveryFees['local-delivery']})</label></div>
                            <div className="form-check"><input type="radio" className="form-check-input" name="delivery" id="national" value="national-delivery" onChange={e => setDeliveryMethod(e.target.value)} required /><label htmlFor="national" className="form-check-label">National Delivery (+ PHP {deliveryFees['national-delivery']})</label></div>
                        </div>

                        <div className="alert alert-info">
                            <p className="mb-1 fs-5"><strong>Total Amount: PHP {totalAmount.toLocaleString()}</strong></p>
                            <p className="mb-0"><i className="bi bi-info-circle-fill me-1"></i>You will be prompted to upload payment proof on the next screen after confirming your delivery details.</p>
                        </div>

                        <div className="d-flex justify-content-end gap-2 mt-4">
                            <button type="button" className="btn btn-secondary" onClick={() => setShowOrderForm(false)}><i className="bi bi-x-lg me-1"></i>Cancel</button>
                            <button type="submit" className="btn btn-success btn-lg" disabled={orderSubmitting || !deliveryMethod}>{orderSubmitting ? 'Placing Order...' : <><i className="bi bi-check-circle-fill me-1"></i>Confirm & Proceed to Payment</>}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
      </div>
    </div>
  );
}

export default B2CListingDetailsView;