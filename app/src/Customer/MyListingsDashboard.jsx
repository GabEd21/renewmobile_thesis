import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function MyListingsDashboard({ currentUser }) {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoading(true);
    setError('');

    const listingsColRef = collection(db, "deviceListings");
    const q = query(
      listingsColRef,
      where("sellerId", "==", currentUser.uid),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedListings = [];
      snapshot.forEach(doc => {
        fetchedListings.push({ id: doc.id, ...doc.data() });
      });
      setListings(fetchedListings);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching listings:", err);
      setError("Failed to load your listings.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  useEffect(() => {
    let result = listings;
    if (filters.keyword) {
      const lowerKeyword = filters.keyword.toLowerCase();
      result = result.filter(l =>
        (l.brand && l.brand.toLowerCase().includes(lowerKeyword)) ||
        (l.model && l.model.toLowerCase().includes(lowerKeyword))
      );
    }
    if (filters.status) {
      result = result.filter(l => l.status === filters.status);
    }
    setFilteredListings(result);
  }, [listings, filters]);

  const filterFields = [
    { name: 'keyword', label: 'Brand or Model', placeholder: 'e.g. Apple or iPhone 12' },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { value: 'available', label: 'Available' },
        { value: 'sold', label: 'Sold' },
        { value: 'on_hold', label: 'On Hold' }
      ]
    }
  ];
  
  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status === 'available') badgeClass = 'success';
    else if (status === 'on_hold') badgeClass = 'primary';
    else if (status === 'sold') badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass} text-capitalize`}>{status.replace(/_/g, ' ')}</span>;
  };

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading listings...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card shadow-sm">
      <div className="card-header d-flex justify-content-between align-items-center">
        <h4 className="mb-0">My Device Listings</h4>
        <button className="btn btn-primary" onClick={() => navigate('/app/create-listing')}>
            <i className="bi bi-plus-circle-fill me-2"></i>Create New Listing
        </button>
      </div>
      <div className="card-body">
        <SearchFilter fields={filterFields} onFilterChange={handleFilterChange} initialFilters={filters} />
        
        {filteredListings.length === 0 && (
          <div className="text-center p-4">
            <p className="text-muted">
            {listings.length > 0
              ? "No listings match your current filters."
              : "You haven't listed any devices yet. Click the button above to create one!"
            }
            </p>
          </div>
        )}

        <div className="list-group mt-3">
          {filteredListings.map(listing => (
            <div key={listing.id} className="list-group-item mb-2 border rounded shadow-sm">
              <div className="row g-3 align-items-center">
                <div className="col-md-2 text-center">
                    {listing.imageUrls && listing.imageUrls.length > 0 && (
                        <img src={listing.imageUrls[0]} alt={`${listing.brand} ${listing.model}`} className="img-fluid rounded" style={{maxWidth: '100px', maxHeight: '100px', objectFit: 'cover'}}/>
                    )}
                </div>
                <div className="col-md-7">
                    <h5 className="mb-1">{listing.brand} {listing.model}</h5>
                    <p className="mb-1 text-capitalize">
                        <strong>Condition:</strong> {listing.condition.replace(/_/g, ' ')}
                    </p>
                    {listing.askingPrice != null && <p className="mb-1"><strong>Asking Price:</strong> PHP {listing.askingPrice.toLocaleString()}</p>}
                     <small className="text-muted">Listed: {listing.createdAt?.toDate().toLocaleDateString()}</small>
                </div>
                <div className="col-md-3 text-md-end">
                    <div className="mb-2">
                        {getStatusBadge(listing.status)}
                    </div>
                    <button
                        className="btn btn-sm btn-primary"
                        onClick={() => navigate(`/app/view-listing-offers/${listing.id}`)}
                    >
                        <i className="bi bi-card-list me-2"></i>View Details & Offers
                    </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default MyListingsDashboard;