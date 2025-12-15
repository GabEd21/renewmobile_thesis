import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function BrowseB2CListings({ currentUser, onToggleWatchlist }) {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', type: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');

    const listingsColRef = collection(db, "deviceListings");
    const q = query(
      listingsColRef,
      where("status", "==", "available"),
      where("listingType", "in", ["b2c_refurbished", "b2c_part"]),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedListings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setListings(fetchedListings);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching B2C listings:", err);
      setError("Failed to load available devices.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  useEffect(() => {
    let result = listings;
    if (filters.keyword) {
      const k = filters.keyword.toLowerCase();
      result = result.filter(l =>
        (l.brand?.toLowerCase().includes(k)) ||
        (l.model?.toLowerCase().includes(k)) ||
        (l.partType?.toLowerCase().includes(k)) ||
        (l.sellerName?.toLowerCase().includes(k))
      );
    }
    if (filters.type) {
      result = result.filter(l => l.listingType === filters.type);
    }
    setFilteredListings(result);
  }, [listings, filters]);

  const filterFields = [
    { name: 'keyword', label: 'Keyword', placeholder: 'Search by device, part, or seller...' },
    {
      name: 'type',
      label: 'Listing Type',
      type: 'select',
      options: [
        { value: 'b2c_refurbished', label: 'Refurbished Device' },
        { value: 'b2c_part', label: 'Part' }
      ]
    }
  ];

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading devices...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4><i className="bi bi-shop me-2"></i>Browse Refurbished Devices & Parts</h4>
      </div>
      <div className="card-body">
        <SearchFilter fields={filterFields} onFilterChange={handleFilterChange} initialFilters={filters} />
        
        {filteredListings.length === 0 && (
            <div className="text-center p-5">
                <i className="bi bi-search-heart fs-1 text-muted"></i>
                <h5 className="mt-3">No Items Found</h5>
                {listings.length > 0
                    ? <p>No items match your current filters. Try adjusting your search.</p>
                    : <p>No refurbished devices or parts are currently available for sale. Check back soon!</p>
                }
            </div>
        )}
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
          {filteredListings.map(listing => {
            const isWatchlisted = currentUser.watchlist?.includes(listing.id);
            return (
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
                  <div className="d-flex justify-content-between align-items-start">
                    <h5 className="card-title mb-1 me-2">
                      {listing.listingType === 'b2c_part'
                        ? listing.partType
                        : `${listing.brand} ${listing.model}`
                      }
                    </h5>
                    <button
                      className={`btn btn-sm ${isWatchlisted ? 'btn-warning' : 'btn-outline-secondary'}`}
                      onClick={() => onToggleWatchlist(listing.id)}
                      title={isWatchlisted ? 'Remove from watchlist' : 'Save for later'}
                    >
                        <i className={`bi ${isWatchlisted ? 'bi-star-fill' : 'bi-star'}`}></i>
                    </button>
                  </div>

                  <p className="card-text mb-2"><small className="text-muted">Sold by: {listing.sellerName}</small></p>
                  <p className="card-text">
                    Condition: <span className="badge bg-info text-dark">{listing.condition?.replace(/_/g, ' ')}</span>
                  </p>
                  {listing.listingType === 'b2c_part' && listing.sourceDevice && (
                    <p className="card-text"><small>From: {listing.sourceDevice}</small></p>
                  )}
                  {listing.description && <p className="card-text text-truncate small" style={{maxHeight: '3.6em'}}>{listing.description}</p>}
                  
                  <div className="mt-auto pt-3">
                    <p className="card-text fs-4 fw-bold text-end mb-3 text-success">PHP {listing.askingPrice?.toLocaleString()}</p>
                    <button className="btn btn-primary w-100" onClick={() => navigate(`/app/b2c-listing-details/${listing.id}`)}>
                        <i className="bi bi-eye-fill me-1"></i> View & Buy
                    </button>
                  </div>
                </div>
                <div className="card-footer bg-white border-top-0 pt-0">
                    <small className="text-muted">Listed: {listing.createdAt?.toDate().toLocaleDateString()}</small>
                </div>
              </div>
            </div>
          )})}
        </div>
      </div>
    </div>
  );
}

export default BrowseB2CListings;