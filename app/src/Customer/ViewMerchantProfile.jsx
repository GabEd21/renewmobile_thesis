import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../firebaseConfig';

const renderStars = (rating, size = 'md') => {
    if (typeof rating !== 'number' || rating <= 0) return <span className="text-muted">No rating</span>;
    
    const fullStars = Math.floor(rating);
    const halfStar = rating % 1 >= 0.5;
    const emptyStars = 5 - fullStars - (halfStar ? 1 : 0);
    const starSize = size === 'sm' ? '' : 'fs-5';

    return (
        <span className="text-nowrap">
            {[...Array(fullStars)].map((_, i) => <i key={`full-${i}`} className={`bi bi-star-fill text-warning ${starSize}`}></i>)}
            {halfStar && <i className={`bi bi-star-half text-warning ${starSize}`}></i>}
            {[...Array(emptyStars)].map((_, i) => <i key={`empty-${i}`} className={`bi bi-star text-warning ${starSize}`}></i>)}
            <span className={`ms-2 align-middle ${size === 'sm' ? 'small' : ''}`}>{rating.toFixed(1)}</span>
        </span>
    );
};

function ViewMerchantProfile({ currentUser }) {
  const { merchantId } = useParams();
  const navigate = useNavigate();

  const [merchant, setMerchant] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!merchantId) {
      setError("Merchant ID is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setReviewsLoading(true);
    setError('');
    const merchantDocRef = doc(db, "users", merchantId);

    getDoc(merchantDocRef).then(docSnap => {
      if (docSnap.exists() && docSnap.data().role === 'merchant') {
        setMerchant({ id: docSnap.id, ...docSnap.data() });

        const reviewsQuery = query(collection(db, "reviews"), where("merchantId", "==", merchantId), orderBy("createdAt", "desc"));
        getDocs(reviewsQuery)
            .then(reviewsSnap => {
                setReviews(reviewsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            })
            .catch(err => console.error("Error fetching reviews:", err))
            .finally(() => setReviewsLoading(false));

      } else {
        setError("Merchant not found or user is not a merchant.");
        setReviewsLoading(false);
      }
      setLoading(false);
    }).catch(err => {
      console.error("Error fetching merchant profile:", err);
      setError("Failed to load merchant profile.");
      setLoading(false);
      setReviewsLoading(false);
    });

  }, [merchantId]);

  const handleStartChatClick = () => {
    if (!merchant) return;
    const chatContextValue = {
      targetUserId: merchant.id,
      initialMessageText: `Hello ${merchant.name}, I'd like to inquire about your services.`,
      initialReferencedItem: null
    };
    navigate('/app/chat', { state: chatContextValue });
  };

  const handleRequestService = (serviceType) => {
    if (!merchant) return;
    const merchantContext = {
      merchantId: merchant.id,
      merchantName: merchant.name,
      merchantEmail: merchant.email
    };
    if (serviceType === 'fixPhone') {
      navigate('/app/service-request-fix-phone', { state: { merchantContext } });
    } else if (serviceType === 'sellBrokenPhone') {
      navigate('/app/service-request-sell-broken-phone', { state: { merchantContext } });
    }
  };

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading profile...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error} <button onClick={() => navigate('/app/browse-merchants')} className="btn btn-link">Back to Merchants</button></div>;
  }

  if (!merchant) {
    return <div className="alert alert-warning">Merchant data not available. <button onClick={() => navigate('/app/browse-merchants')} className="btn btn-link">Back to Merchants</button></div>;
  }

  return (
    <div>
      <button onClick={() => navigate('/app/browse-merchants')} className="btn btn-outline-secondary mb-3">
        <i className="bi bi-arrow-left me-1"></i> Back to Merchants
      </button>

      <div className="row">
        <div className="col-lg-4">
            <div className="card mb-4 shadow-sm">
                <div className="card-body text-center">
                    <i className="bi bi-person-workspace display-1 text-primary"></i>
                    <h4 className="my-3">{merchant.name}</h4>
                    {merchant.isVerified && (
                        <p className="text-primary mb-2">
                            <i className="bi bi-patch-check-fill me-1"></i>
                            <strong>Verified Merchant</strong>
                        </p>
                    )}
                    <p className="text-muted mb-1">{merchant.email}</p>
                    <div className="d-flex justify-content-center align-items-center mb-3">
                        {merchant.ratingCount > 0 ? (
                            <>
                                {renderStars(merchant.avgOverall)}
                                <span className="ms-2 text-muted small">({merchant.ratingCount} reviews)</span>
                            </>
                        ) : (
                            <span className="text-muted small">No reviews yet.</span>
                        )}
                    </div>
                    <button className="btn btn-info w-100" onClick={handleStartChatClick}>
                        <i className="bi bi-chat-dots-fill me-1"></i> Chat with Merchant
                    </button>
                </div>
            </div>
            
            <div className="card mb-4 shadow-sm">
                <div className="card-header">
                    <h5 className="mb-0"><i className="bi bi-graph-up me-2"></i>Track Record</h5>
                </div>
                <div className="card-body">
                    <p><strong>Devices Sold:</strong> {merchant.salesCompletedCount || 0}</p>
                    <p><strong>Repairs Completed:</strong> {merchant.repairsCompletedCount || 0}</p>
                    <hr/>
                    <h6 className="text-muted">Performance Metrics</h6>
                    <p><strong>Offer Acceptance Rate:</strong> {merchant.offerAcceptanceRate != null ? `${merchant.offerAcceptanceRate.toFixed(1)}%` : 'N/A'}</p>
                    <p><strong>Successful Transaction Rate:</strong> {merchant.successfulTransactionRate != null ? `${merchant.successfulTransactionRate.toFixed(1)}%` : 'N/A'}</p>
                    <p className="mb-0"><strong>Dispute Rate:</strong> {merchant.disputeRate != null ? `${merchant.disputeRate.toFixed(1)}%` : 'N/A'}</p>
                </div>
            </div>

            <div className="card mb-4 shadow-sm">
                <div className="card-header">
                    <h5 className="mb-0"><i className="bi bi-graph-up me-2"></i>Track Record</h5>
                </div>
                <div className="card-body">
                    <p><strong>Devices Sold:</strong> {merchant.salesCompletedCount || 0}</p>
                    <p className="mb-0"><strong>Repairs Completed:</strong> {merchant.repairsCompletedCount || 0}</p>
                </div>
            </div>

            <div className="card mb-4 shadow-sm">
                <div className="card-header">
                    <h5 className="mb-0"><i className="bi bi-card-checklist me-2"></i>Request a Service</h5>
                </div>
                <div className="card-body p-3">
                    <div className="d-grid gap-2">
                        <button className="btn btn-outline-primary" onClick={() => handleRequestService('fixPhone')}>
                            <i className="bi bi-tools me-1"></i> Fix My Phone
                        </button>
                        <button className="btn btn-outline-primary" onClick={() => handleRequestService('sellBrokenPhone')}>
                            <i className="bi bi-cash-coin me-1"></i> Sell Broken Phone
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <div className="col-lg-8">
            <div className="card mb-4 shadow-sm">
                <div className="card-header"><h5 className="mb-0"><i className="bi bi-wrench-adjustable-circle-fill me-2"></i>Services Offered</h5></div>
                <div className="card-body">
                    {merchant.services && merchant.services.length > 0 ? (
                        <div className="d-flex flex-wrap gap-2">
                            {merchant.services.map(service => (
                                <span key={service} className="badge bg-primary rounded-pill">{service}</span>
                            ))}
                        </div>
                    ) : (
                        <p className="mb-0 text-muted">This merchant has not listed any specific services.</p>
                    )}
                </div>
            </div>

            {merchant.portfolio && merchant.portfolio.length > 0 && (
                <div className="card mb-4 shadow-sm">
                    <div className="card-header"><h5 className="mb-0"><i className="bi bi-images me-2"></i>Gallery of Work</h5></div>
                    <div className="card-body">
                        <div className="row g-3">
                            {merchant.portfolio.map((item, index) => (
                                <div className="col-md-6" key={index}>
                                    <div className="card">
                                      <img src={item.imageUrl} className="card-img-top" style={{height: '200px', objectFit: 'cover'}} alt="Portfolio item"/>
                                      {item.caption && <div className="card-footer"><p className="small mb-0 fst-italic">{item.caption}</p></div>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {merchant.ratingCount > 0 && (
                <div className="card mb-4 shadow-sm">
                    <div className="card-header"><h5 className="mb-0"><i className="bi bi-star-half me-2"></i>Rating Details</h5></div>
                    <div className="card-body">
                        <ul className="list-group list-group-flush">
                            <li className="list-group-item d-flex justify-content-between align-items-center">Responsiveness: {renderStars(merchant.avgResponsiveness, 'sm')}</li>
                            <li className="list-group-item d-flex justify-content-between align-items-center">Fairness of Pricing: {renderStars(merchant.avgFairness, 'sm')}</li>
                            <li className="list-group-item d-flex justify-content-between align-items-center">Quality of Service/Item: {renderStars(merchant.avgQuality, 'sm')}</li>
                            <li className="list-group-item d-flex justify-content-between align-items-center">Professionalism: {renderStars(merchant.avgProfessionalism, 'sm')}</li>
                        </ul>
                    </div>
                </div>
            )}
            <div className="card shadow-sm">
                <div className="card-header"><h5 className="mb-0"><i className="bi bi-chat-quote-fill me-2"></i>Customer Reviews</h5></div>
                <div className="card-body">
                    {reviewsLoading ? (
                        <p>Loading reviews...</p>
                    ) : reviews.length > 0 ? (
                        <div className="list-group list-group-flush">
                            {reviews.map(review => (
                                <div key={review.id} className="list-group-item px-0">
                                    <div className="d-flex w-100 justify-content-between">
                                        <h6 className="mb-1">{review.customerName}</h6>
                                        {renderStars(review.overallRating, 'sm')}
                                    </div>
                                    <p className="mb-1 mt-2 fst-italic">"{review.reviewText || 'No written feedback.'}"</p>
                                    <small className="text-muted">{review.createdAt?.toDate().toLocaleDateString()}</small>
                                </div>
                            ))}
                        </div>
                    ) : <p>This merchant has no reviews yet.</p>
                    }
                </div>
            </div>
        </div>
      </div>
    </div>
  );
}

export default ViewMerchantProfile;