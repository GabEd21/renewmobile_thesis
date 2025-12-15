import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

const AVAILABLE_SERVICES = [
  "iPhone Screen Repair",
  "Samsung Battery Replacement",
  "Water Damage Repair",
  "Data Recovery",
  "General Diagnostics",
  "Software Troubleshooting"
];

const renderStars = (rating) => {
    if (typeof rating !== 'number' || rating <= 0) return <span className="text-muted small">No reviews yet</span>;
    
    const fullStars = Math.floor(rating);
    const halfStar = rating % 1 >= 0.5;
    const emptyStars = 5 - fullStars - (halfStar ? 1 : 0);

    return (
        <span className="text-nowrap">
            {[...Array(fullStars)].map((_, i) => <i key={`full-${i}`} className={`bi bi-star-fill text-warning`}></i>)}
            {halfStar && <i className={`bi bi-star-half text-warning`}></i>}
            {[...Array(emptyStars)].map((_, i) => <i key={`empty-${i}`} className={`bi bi-star text-warning`}></i>)}
            <span className={`ms-2 align-middle small`}>{rating.toFixed(1)}</span>
        </span>
    );
};

function BrowseMerchants({ currentUser }) {
  const navigate = useNavigate();
  const [merchants, setMerchants] = useState([]);
  const [filteredMerchants, setFilteredMerchants] = useState([]);
  const [filters, setFilters] = useState({ name: '', email: '', service: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');

    const usersColRef = collection(db, "users");
    const q = query(
      usersColRef,
      where("role", "==", "merchant"),
      orderBy("name", "asc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedMerchants = [];
      snapshot.forEach(doc => {
        if (doc.id !== currentUser.uid) {
          fetchedMerchants.push({ id: doc.id, ...doc.data() });
        }
      });
      setMerchants(fetchedMerchants);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching merchants:", err);
      setError("Failed to load merchants list.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser.uid]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  useEffect(() => {
    let result = merchants;
    if (filters.name) {
      result = result.filter(m => m.name && m.name.toLowerCase().includes(filters.name.toLowerCase()));
    }
    if (filters.email) {
      result = result.filter(m => m.email && m.email.toLowerCase().includes(filters.email.toLowerCase()));
    }
    if (filters.service) {
      result = result.filter(m => m.services && m.services.includes(filters.service));
    }
    setFilteredMerchants(result);
  }, [merchants, filters]);

  const filterFields = [
    { name: 'name', label: 'Merchant Name', placeholder: 'e.g. John Doe' },
    { name: 'email', label: 'Merchant Email', placeholder: 'e.g. merchant@example.com' },
    {
        name: 'service',
        label: 'Service Offered',
        type: 'select',
        placeholder: 'Filter by service...',
        options: AVAILABLE_SERVICES.map(s => ({ value: s, label: s }))
    }
  ];

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading merchants...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4><i className="bi bi-person-workspace me-2"></i>Available Merchants</h4>
      </div>
      <div className="card-body">
        <SearchFilter fields={filterFields} onFilterChange={handleFilterChange} initialFilters={filters} />
        
        {filteredMerchants.length === 0 && (
            <div className="text-center p-5">
                <i className="bi bi-search fs-1 text-muted"></i>
                <h5 className="mt-3">No Merchants Found</h5>
                <p>No merchants found matching your criteria.</p>
            </div>
        )}

        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
          {filteredMerchants.map(merchant => (
            <div key={merchant.id} className="col">
              <div className="card h-100 text-center shadow-sm">
                <div className="card-body d-flex flex-column">
                  <i className="bi bi-person-circle fs-1 text-secondary mb-2"></i>
                  <h5 className="card-title">
                    {merchant.name}
                    {merchant.isVerified && <i className="bi bi-patch-check-fill text-primary ms-2" title="Verified Merchant"></i>}
                  </h5>
                  <div className="mb-3">
                    {renderStars(merchant.avgOverall)}
                  </div>
                  <p className="card-text text-muted small">{merchant.email}</p>
                  <div className="mt-auto">
                    <button
                      className="btn btn-primary"
                      onClick={() => navigate(`/app/view-merchant-profile/${merchant.id}`)}
                    >
                      <i className="bi bi-eye-fill me-1"></i> View Profile
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default BrowseMerchants;