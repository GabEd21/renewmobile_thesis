import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, serverTimestamp, writeBatch, arrayUnion } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';

function UserManagement({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', role: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionInProgress, setActionInProgress] = useState(null); // store userId of action
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [userForReview, setUserForReview] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isWarnModalOpen, setIsWarnModalOpen] = useState(false);
  const [userForWarning, setUserForWarning] = useState(null);
  const [warningReason, setWarningReason] = useState('');

  useEffect(() => {
    setLoading(true);
    const usersQuery = query(collection(db, 'users'));
    const unsubscribe = onSnapshot(usersQuery, (snapshot) => {
      setUsers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.error(err);
      setError('Failed to load users.');
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let result = users;
    if (filters.keyword) {
      const k = filters.keyword.toLowerCase();
      result = result.filter(u => u.name?.toLowerCase().includes(k) || u.email?.toLowerCase().includes(k));
    }
    if (filters.role) {
      result = result.filter(u => u.role === filters.role);
    }
    setFilteredUsers(result);
  }, [users, filters]);

  const handleSuspendToggle = async (userId, currentStatus) => {
    setActionInProgress(userId);
    const userRef = doc(db, 'users', userId);
    try {
      await updateDoc(userRef, { isSuspended: !currentStatus });
    } catch (err) {
      console.error('Failed to update suspension status:', err);
      alert('Failed to update user status.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleApproveVerification = async (userId) => {
    setActionInProgress(userId);
    const userRef = doc(db, 'users', userId);
    const batch = writeBatch(db);
    try {
      batch.update(userRef, { isVerified: true, verificationStatus: 'verified' });
      
      const notifRef = doc(collection(db, "notifications"));
      batch.set(notifRef, {
        userId: userId,
        message: 'Congratulations! Your merchant account has been verified by an admin.',
        link: '/app/profile',
        isRead: false,
        timestamp: serverTimestamp()
      });

      await batch.commit();
      if(isReviewModalOpen) setIsReviewModalOpen(false);

    } catch (err) {
      console.error('Failed to verify merchant:', err);
      alert('Failed to verify merchant.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleRejectVerification = async (userId, reason) => {
    if (!reason.trim()) {
        alert("A reason is required for rejection.");
        return;
    }
    setActionInProgress(userId);
    const userRef = doc(db, 'users', userId);
    const batch = writeBatch(db);
    try {
        batch.update(userRef, {
            verificationStatus: 'rejected',
            isVerified: false,
            verificationRejectionReason: reason
        });
        
        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
            userId: userId,
            message: `Your verification request has been rejected. Reason: ${reason}`,
            link: '/app/profile',
            isRead: false,
            timestamp: serverTimestamp()
        });

        await batch.commit();
        setIsReviewModalOpen(false);
    } catch (err) {
        console.error('Failed to reject verification:', err);
        alert('Failed to reject verification.');
    } finally {
        setActionInProgress(null);
    }
  };

  const handleSendWarning = async (userId, reason) => {
    if (!reason.trim()) {
        alert("A reason for the warning is required.");
        return;
    }
    setActionInProgress(userId);
    const userRef = doc(db, 'users', userId);
    const batch = writeBatch(db);
    try {
        batch.update(userRef, {
            warnings: arrayUnion({
                reason: reason,
                timestamp: serverTimestamp(),
                adminId: currentUser.uid,
                adminName: currentUser.name
            })
        });
        
        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
            userId: userId,
            message: `You have received a formal warning from an administrator. Reason: ${reason}`,
            link: '/app/profile',
            isRead: false,
            timestamp: serverTimestamp()
        });

        await batch.commit();
        setIsWarnModalOpen(false);
    } catch (err) {
        console.error('Failed to send warning:', err);
        alert('Failed to send warning.');
    } finally {
        setActionInProgress(null);
    }
  };

  const openWarnModal = (user) => {
    setUserForWarning(user);
    setWarningReason('');
    setIsWarnModalOpen(true);
  };

  const openReviewModal = (user) => {
    setUserForReview(user);
    setRejectionReason('');
    setIsReviewModalOpen(true);
  };

  const filterFields = [
    { name: 'keyword', placeholder: 'Search by name or email...' },
    {
      name: 'role', type: 'select',
      options: [
        { value: 'customer', label: 'Customer' },
        { value: 'merchant', label: 'Merchant' },
        { value: 'recycler', label: 'Recycler' },
        { value: 'admin', label: 'Admin' },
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
              <th>User</th>
              <th>Role</th>
              <th>Joined</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map(user => (
              <tr key={user.id}>
                <td>
                  <strong>{user.name}</strong><br />
                  <small className="text-muted">{user.email}</small>
                </td>
                <td className="text-capitalize">{user.role}</td>
                <td>
                  {user.createdAt && typeof user.createdAt.toDate === 'function'
                    ? user.createdAt.toDate().toLocaleDateString()
                    : 'N/A'}
                </td>
                <td>
                  {user.isSuspended && <span className="badge bg-danger">Suspended</span>}
                  {!user.isSuspended && <span className="badge bg-success">Active</span>}
                  {user.warnings && user.warnings.length > 0 &&
                    <span className="badge bg-dark ms-1" title={`${user.warnings.length} warning(s) on record`}>
                      <i className="bi bi-exclamation-triangle-fill me-1"></i>{user.warnings.length}
                    </span>
                  }
                  {user.role === 'merchant' && (
                    (user.verificationStatus === 'verified') ? <span className="badge bg-primary ms-1">Verified</span> :
                    (user.verificationStatus === 'pending') ? <span className="badge bg-warning text-dark ms-1">Pending Review</span> :
                    (user.verificationStatus === 'rejected') ? <span className="badge bg-danger ms-1">Rejected</span> :
                    <span className="badge bg-secondary ms-1">Unverified</span>
                  )}
                </td>
                <td>
                  {user.role !== 'admin' && (
                    <div className="btn-group" role="group">
                      <button
                        className={`btn btn-sm ${user.isSuspended ? 'btn-success' : 'btn-warning'}`}
                        onClick={() => handleSuspendToggle(user.id, user.isSuspended)}
                        disabled={actionInProgress === user.id}
                      >
                        {actionInProgress === user.id ? <span className="spinner-border spinner-border-sm"/> : (user.isSuspended ? 'Unsuspend' : 'Suspend')}
                      </button>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => openWarnModal(user)}
                        disabled={actionInProgress === user.id}
                      >
                        {actionInProgress === user.id ? <span className="spinner-border spinner-border-sm"/> : 'Warn'}
                      </button>
                      {user.role === 'merchant' && user.verificationStatus === 'pending' && (
                         <button
                            className="btn btn-sm btn-info"
                            onClick={() => openReviewModal(user)}
                            disabled={actionInProgress === user.id}
                          >
                           {actionInProgress === user.id ? <span className="spinner-border spinner-border-sm"/> : 'Review'}
                         </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isReviewModalOpen && userForReview && (
        <>
          <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Review Merchant Verification</h5>
                  <button type="button" className="btn-close" onClick={() => setIsReviewModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <h6>Merchant: {userForReview.name} ({userForReview.email})</h6>
                  <hr/>
                  <h6>Submitted Documents</h6>
                  <div className="row g-3">
                    {userForReview.verificationDocuments?.map(doc => (
                      <div className="col-md-6" key={doc.type}>
                        <div className="card">
                          <div className="card-header">{doc.type.replace(/_/g, ' ')}</div>
                          <div className="card-body text-center">
                            <a href={doc.url} target="_blank" rel="noopener noreferrer">
                              <img src={doc.url} alt={doc.type} className="img-fluid rounded" style={{maxHeight: '300px'}}/>
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <hr/>
                  <div className="mb-3">
                    <label htmlFor="rejectionReason" className="form-label">Rejection Reason (if applicable)</label>
                    <textarea
                      id="rejectionReason"
                      className="form-control"
                      rows="2"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Provide a clear reason if rejecting."
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setIsReviewModalOpen(false)} disabled={actionInProgress === userForReview.id}>Close</button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleRejectVerification(userForReview.id, rejectionReason)}
                    disabled={actionInProgress === userForReview.id || !rejectionReason.trim()}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={() => handleApproveVerification(userForReview.id)}
                    disabled={actionInProgress === userForReview.id}
                  >
                    Approve
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show"></div>
        </>
      )}

      {isWarnModalOpen && userForWarning && (
        <>
          <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Issue Warning to {userForWarning.name}</h5>
                  <button type="button" className="btn-close" onClick={() => setIsWarnModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <p>This action will send a formal warning to the user and log it on their account. The user will be notified.</p>
                  <div className="mb-3">
                    <label htmlFor="warningReason" className="form-label">Reason for Warning</label>
                    <textarea
                      id="warningReason"
                      className="form-control"
                      rows="3"
                      value={warningReason}
                      onChange={(e) => setWarningReason(e.target.value)}
                      placeholder="Provide a clear reason for the warning. This will be visible to the user."
                      required
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setIsWarnModalOpen(false)} disabled={actionInProgress === userForWarning.id}>Cancel</button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleSendWarning(userForWarning.id, warningReason)}
                    disabled={actionInProgress === userForWarning.id || !warningReason.trim()}
                  >
                    {actionInProgress === userForWarning.id ? 'Sending...' : 'Send Warning'}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show"></div>
        </>
      )}
    </div>
  );
}

export default UserManagement;