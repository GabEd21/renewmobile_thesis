import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function MyWatchlist({ currentUser, onToggleWatchlist }) {
    const navigate = useNavigate();
    const [watchlistItems, setWatchlistItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchWatchlistItems = async () => {
            if (!currentUser?.watchlist || currentUser.watchlist.length === 0) {
                setLoading(false);
                setWatchlistItems([]);
                return;
            }

            setLoading(true);
            try {
                // Firestore 'in' query is limited to 30 elements at a time.
                const watchlistIds = currentUser.watchlist;
                const fetchedItems = [];
                // Process in chunks of 30
                for (let i = 0; i < watchlistIds.length; i += 30) {
                    const chunk = watchlistIds.slice(i, i + 30);
                    const listingsRef = collection(db, 'deviceListings');
                    const q = query(listingsRef, where('__name__', 'in', chunk));
                    const querySnapshot = await getDocs(q);
                    querySnapshot.forEach(doc => {
                        fetchedItems.push({ id: doc.id, ...doc.data() });
                    });
                }
                setWatchlistItems(fetchedItems);
            } catch (err) {
                console.error("Error fetching watchlist items:", err);
                setError("Failed to load your watchlist.");
            } finally {
                setLoading(false);
            }
        };

        fetchWatchlistItems();
    }, [currentUser.watchlist]);

    if (loading) {
        return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    }
    
    if (error) {
        return <div className="alert alert-danger">{error}</div>;
    }

    return (
        <div className="card">
            <div className="card-header">
                <h4><i className="bi bi-bookmarks-fill me-2"></i>My Watchlist</h4>
            </div>
            <div className="card-body">
                {watchlistItems.length === 0 ? (
                    <div className="text-center p-5">
                        <i className="bi bi-moon-stars fs-1 text-muted"></i>
                        <h5 className="mt-3">Your Watchlist is Empty</h5>
                        <p>You haven't saved any items yet. Start browsing to add items to your watchlist!</p>
                        <button className="btn btn-primary" onClick={() => navigate('/app/browse-b2c-listings')}>
                            <i className="bi bi-shop me-1"></i> Browse Devices & Parts
                        </button>
                    </div>
                ) : (
                    <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
                        {watchlistItems.map(listing => (
                            <div key={listing.id} className="col">
                                <div className="card h-100 shadow-sm">
                                    {listing.imageUrls && listing.imageUrls.length > 0 ? (
                                        <img src={listing.imageUrls[0]} className="card-img-top" alt={listing.listingType === 'b2c_part' ? listing.partType : `${listing.brand} ${listing.model}`} style={{ height: '200px', objectFit: 'contain', paddingTop: '10px' }}/>
                                    ) : (
                                        <div className="d-flex justify-content-center align-items-center bg-light" style={{ height: '200px' }}>
                                            <i className="bi bi-image-alt fs-1 text-muted"></i>
                                        </div>
                                    )}
                                    <div className="card-body d-flex flex-column">
                                        <h5 className="card-title">
                                            {listing.listingType === 'b2c_part' ? listing.partType : `${listing.brand} ${listing.model}`}
                                        </h5>
                                        <p className="card-text mb-2"><small className="text-muted">Sold by: {listing.sellerName}</small></p>
                                        <p className="card-text fs-4 fw-bold text-end text-success">PHP {listing.askingPrice?.toLocaleString()}</p>
                                        <div className="mt-auto d-grid gap-2">
                                            <button className="btn btn-primary" onClick={() => navigate(`/app/b2c-listing-details/${listing.id}`)}>
                                                <i className="bi bi-eye-fill me-1"></i> View Details
                                            </button>
                                            <button className="btn btn-outline-danger" onClick={() => onToggleWatchlist(listing.id)}>
                                                <i className="bi bi-trash-fill me-1"></i> Remove
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default MyWatchlist;