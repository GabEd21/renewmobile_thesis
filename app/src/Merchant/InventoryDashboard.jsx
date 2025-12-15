import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function InventoryDashboard({ currentUser }) {
  const navigate = useNavigate();
  const location = useLocation();
  
  const [devices, setDevices] = useState([]);
  const [parts, setParts] = useState([]);
  const [recycledItems, setRecycledItems] = useState([]);
  
  const [filteredDevices, setFilteredDevices] = useState([]);
  const [filteredParts, setFilteredParts] = useState([]);
  const [filteredRecycled, setFilteredRecycled] = useState([]);

  const [deviceFilters, setDeviceFilters] = useState({ keyword: '', status: '' });
  const [partFilters, setPartFilters] = useState({ keyword: '', condition: '', status: '' });
  const [recycledFilters, setRecycledFilters] = useState({ keyword: '' });
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [activeTab, setActiveTab] = useState(location.state?.activeTab || 'devices');

  useEffect(() => {
    if (location.state?.activeTab) {
      setActiveTab(location.state.activeTab);
    }
  }, [location.state]);

  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoading(true);
    setError('');

    let isMounted = true;
    const unsubscribes = [];
    let loadCounter = 3;
    const doneLoading = () => {
        if (!isMounted) return;
        loadCounter--;
        if (loadCounter === 0) {
            setLoading(false);
        }
    };

    const inventoryQuery = query(collection(db, "inventory"), where("merchantId", "==", currentUser.uid), orderBy("purchaseDate", "desc"));
    unsubscribes.push(onSnapshot(inventoryQuery,
      (snapshot) => { if (isMounted) setDevices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))); doneLoading(); },
      (err) => { console.error("Error fetching devices:", err); if (isMounted) setError(prev => prev + " Failed to load devices. "); doneLoading(); }
    ));

    const partsQuery = query(collection(db, "harvestedParts"), where("merchantId", "==", currentUser.uid), orderBy("harvestedAt", "desc"));
    unsubscribes.push(onSnapshot(partsQuery,
      (snapshot) => { if (isMounted) setParts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))); doneLoading(); },
      (err) => { console.error("Error fetching parts:", err); if (isMounted) setError(prev => prev + " Failed to load parts. "); doneLoading(); }
    ));

    const recyclingQuery = query(collection(db, "recyclingBin"), where("merchantId", "==", currentUser.uid), orderBy("discardedAt", "desc"));
    unsubscribes.push(onSnapshot(recyclingQuery,
      (snapshot) => { if (isMounted) setRecycledItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))); doneLoading(); },
      (err) => { console.error("Error fetching recycled items:", err); if (isMounted) setError(prev => prev + " Failed to load recycled items. "); doneLoading(); }
    ));

    return () => {
      isMounted = false;
      unsubscribes.forEach(unsub => unsub());
    }
  }, [currentUser?.uid]);

  // Filtering Effects
  useEffect(() => {
    let result = devices;
    if (deviceFilters.keyword) {
        const k = deviceFilters.keyword.toLowerCase();
        result = result.filter(d => (d.deviceBrand?.toLowerCase().includes(k) || d.deviceModel?.toLowerCase().includes(k)));
    }
    if (deviceFilters.status) {
        result = result.filter(d => d.status === deviceFilters.status);
    }
    setFilteredDevices(result);
  }, [devices, deviceFilters]);

  useEffect(() => {
    let result = parts;
    if (partFilters.keyword) {
        const k = partFilters.keyword.toLowerCase();
        result = result.filter(p => (p.partType?.toLowerCase().includes(k) || p.originalDeviceModel?.toLowerCase().includes(k)));
    }
    if (partFilters.condition) {
        result = result.filter(p => p.condition === partFilters.condition);
    }
    if (partFilters.status) {
        result = result.filter(p => (p.status || 'in_stock') === partFilters.status);
    }
    setFilteredParts(result);
  }, [parts, partFilters]);

  useEffect(() => {
    let result = recycledItems;
    if (recycledFilters.keyword) {
        const k = recycledFilters.keyword.toLowerCase();
        result = result.filter(r => (r.description?.toLowerCase().includes(k) || r.partType?.toLowerCase().includes(k) || r.originalDeviceModel?.toLowerCase().includes(k)));
    }
    setFilteredRecycled(result);
  }, [recycledItems, recycledFilters]);

  const deviceFilterFields = [
      { name: 'keyword', label: 'Device Brand/Model', placeholder: 'e.g. iPhone 13' },
      { name: 'status', label: 'Status', type: 'select', options: [
          { value: 'in_stock', label: 'In Stock (Processing)' },
          { value: 'published', label: 'Published' },
          { value: 'recycled', label: 'Recycled' }
      ]}
  ];

  const partFilterFields = [
      { name: 'keyword', label: 'Part Type / Source Device', placeholder: 'e.g. Screen or Galaxy S20' },
      { name: 'condition', label: 'Condition', type: 'select', options: [
          { value: 'Excellent', label: 'Excellent' },
          { value: 'Good', label: 'Good' },
          { value: 'Fair', label: 'Fair' },
          { value: 'Poor', label: 'Poor' },
          { value: 'For Parts/Not Working', label: 'For Parts/Not Working' }
      ]},
      { name: 'status', label: 'Status', type: 'select', options: [
          { value: 'in_stock', label: 'In Stock' },
          { value: 'used_in_repair', label: 'Used in Repair' },
          { value: 'listed', label: 'Listed for Sale' },
          { value: 'sold', label: 'Sold' },
      ]}
  ];
  
  const recycledFilterFields = [ { name: 'keyword', label: 'Item / Part Type or Source', placeholder: 'e.g. Battery or iPhone X' } ];
  
  const getDeviceStatusBadge = (status) => {
    const statusMap = { 'in_stock': 'primary', 'published': 'success', 'recycled': 'secondary' };
    return <span className={`badge bg-${statusMap[status] || 'dark'}`}>{status?.replace(/_/g, ' ')}</span>;
  };
  
  const getPartStatusBadge = (status) => {
    const s = status || 'in_stock';
    const statusMap = { 'in_stock': 'success', 'listed': 'success', 'sold': 'secondary', 'on_hold': 'warning', 'used_in_repair': 'secondary' };
    return <span className={`badge bg-${statusMap[s] || 'primary'}`}>{s.replace(/_/g, ' ')}</span>;
  };

  const getRecycledStatusBadge = (status) => {
    const s = status || 'available';
    const statusMap = { 'available': 'success', 'in_lot': 'warning', 'sold': 'secondary' };
    return <span className={`badge bg-${statusMap[s] || 'info'}`}>{s.replace(/_/g, ' ')}</span>;
  };

  const renderDeviceInventory = () => (
    <>
      <SearchFilter fields={deviceFilterFields} onFilterChange={setDeviceFilters} initialFilters={deviceFilters} />
      {loading ? <div className="text-center p-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div> :
       filteredDevices.length === 0 ? <div className="alert alert-info mt-3">No devices match your criteria.</div> : (
        <div className="list-group mt-3">
          {filteredDevices.map(item => (
            <div key={item.id} className="list-group-item p-3">
              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-1 text-center">
                  <img
                    src={item.imageUrls?.[0] || 'https://via.placeholder.com/150'}
                    alt="device"
                    className="img-fluid rounded"
                    style={{ width: '60px', height: '60px', objectFit: 'cover' }}
                  />
                </div>
                <div className="col-12 col-md-4">
                  <h6 className="mb-0">{item.deviceBrand} {item.deviceModel}</h6>
                  <small className="text-muted">{item.conditionDescription}</small>
                </div>
                <div className="col-6 col-lg-2">
                  <small className="d-block text-muted">Purchase Price</small>
                  <strong>PHP {item.purchasePrice?.toLocaleString() || 'N/A'}</strong>
                </div>
                <div className="col-6 col-lg-2">
                  <small className="d-block text-muted">Date Added</small>
                  <strong>{item.purchaseDate?.toDate().toLocaleDateString()}</strong>
                </div>
                <div className="col-6 col-lg-1 text-center">
                  {getDeviceStatusBadge(item.status)}
                </div>
                <div className="col-6 col-lg-2 text-end">
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => navigate(`/app/inventory-details/${item.id}`)}
                    disabled={item.status === 'recycled'}
                  >
                    Manage <i className="bi bi-arrow-right-short"></i>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
  
  const renderPartsInventory = () => (
    <>
      <SearchFilter fields={partFilterFields} onFilterChange={setPartFilters} initialFilters={partFilters} />
      {loading ? <div className="text-center p-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div> :
       filteredParts.length === 0 ? <div className="alert alert-info mt-3">No parts match your criteria.</div> : (
        <div className="list-group mt-3">
          {filteredParts.map(part => (
            <div key={part.id} className="list-group-item p-3">
              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-1 text-center">
                  <img
                    src={part.imageUrl || 'https://via.placeholder.com/150'}
                    alt={part.partType}
                    className="img-fluid rounded"
                    style={{ width: '60px', height: '60px', objectFit: 'cover' }}
                  />
                </div>
                <div className="col-12 col-md-5">
                  <h6 className="mb-0">{part.partType}</h6>
                  <small className="text-muted">From: {part.originalDeviceModel}</small>
                </div>
                <div className="col-6 col-md-2">
                  <small className="d-block text-muted">Condition</small>
                  <strong>{part.condition}</strong>
                </div>
                <div className="col-6 col-md-2 text-center">
                  {getPartStatusBadge(part.status)}
                </div>
                <div className="col-12 col-md-2 text-end">
                  <button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/part-details/${part.id}`)}>
                    Details <i className="bi bi-arrow-right-short"></i>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
  
  const renderRecyclingBin = () => (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <SearchFilter fields={recycledFilterFields} onFilterChange={setRecycledFilters} initialFilters={recycledFilters} />
          <button className="btn btn-success flex-shrink-0" onClick={() => navigate('/app/disposal/create')}>
              <i className="bi bi-recycle me-2"></i>Create Disposal Lot
          </button>
      </div>
      {loading ? <div className="text-center p-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div> :
       filteredRecycled.length === 0 ? <div className="alert alert-info mt-3">No recycled items match your criteria.</div> : (
        <div className="list-group mt-3">
          {filteredRecycled.map(item => (
            <div key={item.id} className="list-group-item p-3">
                <div className="row g-3 align-items-center">
                    <div className="col-12 col-md-1 text-center">
                        <img
                            src={item.imageUrl || 'https://via.placeholder.com/150'}
                            alt={item.description || item.partType}
                            className="img-fluid rounded"
                            style={{ width: '60px', height: '60px', objectFit: 'cover' }}
                        />
                    </div>
                    <div className="col-12 col-md-4">
                        <h6 className="mb-0">{item.description || item.partType}</h6>
                        <small className="text-muted">Source: {item.originalDeviceModel || 'Manual Entry'}</small>
                    </div>
                    <div className="col-6 col-lg-2">
                        <small className="d-block text-muted">Weight</small>
                        <strong>{item.weight ? `${item.weight} g` : 'N/A'}</strong>
                    </div>
                    <div className="col-6 col-lg-2">
                        <small className="d-block text-muted">Discarded</small>
                        <strong>{item.discardedAt?.toDate().toLocaleDateString()}</strong>
                    </div>
                    <div className="col-6 col-lg-1 text-center">
                        {getRecycledStatusBadge(item.status)}
                    </div>
                    <div className="col-6 col-lg-2 text-end">
                        <button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/recycled-item-details/${item.id}`)} title={'View Item Details'}>
                            Details <i className="bi bi-arrow-right-short"></i>
                        </button>
                    </div>
                </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center flex-wrap">
        <h4 className="mb-2 mb-md-0">My Inventory</h4>
        <button className="btn btn-primary" onClick={() => navigate('/app/inventory/add')}>
          <i className="bi bi-plus-lg me-2"></i> Add Item
        </button>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        <ul className="nav nav-pills mb-3">
          <li className="nav-item">
            <button className={`nav-link ${activeTab === 'devices' ? 'active' : ''}`} onClick={() => setActiveTab('devices')}>
              <i className="bi bi-phone me-2"></i>Devices ({devices.length})
            </button>
          </li>
          <li className="nav-item">
            <button className={`nav-link ${activeTab === 'parts' ? 'active' : ''}`} onClick={() => setActiveTab('parts')}>
              <i className="bi bi-motherboard me-2"></i>Harvested Parts ({parts.length})
            </button>
          </li>
          <li className="nav-item">
            <button className={`nav-link ${activeTab === 'recycled' ? 'active' : ''}`} onClick={() => setActiveTab('recycled')}>
              <i className="bi bi-recycle me-2"></i>Recycling Bin ({recycledItems.length})
            </button>
          </li>
        </ul>

        <div className="tab-content">
            {activeTab === 'devices' && renderDeviceInventory()}
            {activeTab === 'parts' && renderPartsInventory()}
            {activeTab === 'recycled' && renderRecyclingBin()}
        </div>
      </div>
    </div>
  );
}

export default InventoryDashboard;