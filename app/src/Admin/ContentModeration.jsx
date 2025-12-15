import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, onSnapshot, doc, writeBatch, serverTimestamp, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function ContentModeration({ currentUser }) {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionInProgress, setActionInProgress] = useState(null);

  useEffect(() => {
    setLoading(true);
    const listingsQuery = query(collection(db, 'deviceListings'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(listingsQuery, (snapshot) => {
      setListings(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.error(err);
      setError('Failed to load listings.');
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let result = listings;
    if (filters.keyword) {
      const k = filters.keyword.toLowerCase();
      result = result.filter(l => l.brand?.toLowerCase().includes(k) || l.model?.toLowerCase().includes(k) || l.sellerName?.toLowerCase().includes(k));
    }
    if (filters.status) {
      result = result.filter(l => l.status === filters.status);
    }
    setFilteredListings(result);
  }, [listings, filters]);

  const handleRemoveListing = async (listingId, sellerId) => {
    if (!window.confirm("Are you sure you want to remove this listing? This will notify the seller.")) {
      return;
    }
    setActionInProgress(listingId);
    const batch = writeBatch(db);
    const listingRef = doc(db, 'deviceListings', listingId);
    batch.update(listingRef, { status: 'removed_by_admin' });

    const notifRef = doc(collection(db, "notifications"));
    batch.set(notifRef, {
      userId: sellerId,
      message: `Your listing (ID: ${listingId.substring(0, 8)}) was removed by an administrator for violating community guidelines.`,
      link: `/app/my-listings`,
      isRead: false,
      timestamp: serverTimestamp()
    });

    try {
      await batch.commit();
    } catch (err) {
      console.error('Failed to remove listing:', err);
      alert('Failed to remove listing.');
    } finally {
      setActionInProgress(null);
    }
  };

  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status === 'available') badgeClass = 'success';
    else if (status === 'on_hold') badgeClass = 'primary';
    else if (status === 'sold') badgeClass = 'dark';
    else if (status === 'removed_by_admin') badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass}`}>{status.replace(/_/g, ' ')}</span>;
  };

  const filterFields = [
    { name: 'keyword', placeholder: 'Search by brand, model, seller...' },
    {
      name: 'status', type: 'select',
      options: [
        { value: 'available', label: 'Available' },
        { value: 'on_hold', label: 'On Hold' },
        { value: 'sold', label: 'Sold' },
        { value: 'removed_by_admin', label: 'Removed by Admin' },
      ]
    }
  ];

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <SearchFilter fields={filterFields} onFilterChange={setFilters} initialFilters={filters} />
      <div className="table-responsive">
        <table className="table table-striped table-hover table-sm">
          <thead>
            <tr>
              <th>Listing</th>
              <th>Seller</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredListings.map(listing => (
              <tr key={listing.id}>
                <td>{listing.brand} {listing.model}</td>
                <td>{listing.sellerName}</td>
                <td>{getStatusBadge(listing.status)}</td>
                <td>{listing.createdAt?.toDate().toLocaleDateString()}</td>
                <td>
                  <div className="btn-group" role="group">
                    <button className="btn btn-sm btn-outline-primary" onClick={() => navigate(`/app/b2c-listing-details/${listing.id}`)}>View</button>
                    {listing.status !== 'removed_by_admin' && (
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => handleRemoveListing(listing.id, listing.sellerId)}
                        disabled={actionInProgress === listing.id}
                      >
                        {actionInProgress === listing.id ? <span className="spinner-border spinner-border-sm"/> : 'Remove'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ContentModeration;