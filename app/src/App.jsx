import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updatePassword as fbUpdatePassword, deleteUser, updateProfile } from 'firebase/auth';
import { getDoc, doc, setDoc, serverTimestamp, deleteDoc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from './firebaseConfig';
import './App.css';

// Layout and Auth
import Layout from './components/Layout';
import Auth from './components/Auth';

// Shared Components
import ChatSystem from './components/ChatSystem';
import ServiceRequestDetailsView from './components/ServiceRequestDetailsView';
import UserProfileManager from './components/UserProfileManager';
import DisputeResolutionCenter from './components/DisputeResolutionCenter';

// Customer Components
import CustomerDashboard from './Customer/CustomerDashboard';
import ViewCustomerProfile from './Customer/ViewCustomerProfile';
import CreateDeviceListing from './Customer/CreateDeviceListing';
import MyListingsDashboard from './Customer/MyListingsDashboard';
import ViewListingOffers from './Customer/ViewListingOffers';
import BrowseMerchants from './Customer/BrowseMerchants';
import ViewMerchantProfile from './Customer/ViewMerchantProfile';
import FixPhoneForm from './Customer/ServiceRequestForms/FixPhoneForm';
import SellBrokenPhoneForm from './Customer/ServiceRequestForms/SellBrokenPhoneForm';
import CustomerOrdersDashboard from './Customer/CustomerOrdersDashboard';
import BrowseB2CListings from './Customer/BrowseB2CListings';
import B2CListingDetailsView from './Customer/B2CListingDetailsView';
import MyWatchlist from './Customer/MyWatchlist';

// Merchant Components
import MerchantDashboard from './Merchant/MerchantDashboard';
import BrowseDeviceListings from './Merchant/BrowseDeviceListings';
import MyOffersDashboard from './Merchant/MyOffersDashboard';
import InventoryDashboard from './Merchant/InventoryDashboard';
import InventoryItemDetailsView from './Merchant/InventoryItemDetailsView';
import AddItemToInventory from './Merchant/AddItemToInventory';
import PartDetailsView from './Merchant/PartDetailsView';
import SalesDashboard from './Merchant/SalesDashboard';
import CreateDisposalRequest from './Merchant/CreateDisposalRequest';
import SelectRecyclers from './Merchant/SelectRecyclers';
import DisposalRequestsDashboard from './Merchant/DisposalRequestsDashboard';
import DisposalRequestDetailsView from './Merchant/DisposalRequestDetailsView';
import InventoryAgingReport from './Merchant/InventoryAgingReport';

import RecycledItemDetailsView from './Merchant/RecycledItemDetailsView';

// Recycler Components
import RecyclerDashboard from './Recycler/RecyclerDashboard';
import BrowseDisposalRequests from './Recycler/BrowseDisposalRequests';
import RecyclerDisposalRequestDetailsView from './Recycler/DisposalRequestDetailsView';

// Admin Components
import AdminDashboard from './Admin/AdminDashboard';


function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [appLoading, setAppLoading] = useState(true);
  const [appError, setAppError] = useState('');
  const [appSuccessMessage, setAppSuccessMessage] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-bs-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => prevTheme === 'light' ? 'dark' : 'light');
  };

  const clearAppMessages = () => {
    setAppError('');
    setAppSuccessMessage('');
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      clearAppMessages();
      if (firebaseUser) {
        try {
          const userDocRef = doc(db, 'users', firebaseUser.uid);
          const userDoc = await getDoc(userDocRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            if (userData.isSuspended) {
                setAppError("Your account has been suspended. Please contact support.");
                await signOut(auth); // Force sign out
                setCurrentUser(null);
            } else {
                setCurrentUser({ uid: firebaseUser.uid, ...userData });
            }
          } else {
            console.error("User document not found in Firestore for authenticated user.");
            setCurrentUser(null);
          }
        } catch (error) {
          setAppError("Error fetching user data.");
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
      }
      setAppLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleSignUp = async (name, email, password, role) => {
    setAppLoading(true);
    clearAppMessages();
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      await updateProfile(user, { displayName: name });
      await setDoc(doc(db, "users", user.uid), {
        name: name,
        email: user.email,
        role: role,
        createdAt: serverTimestamp(),
        isSuspended: false,
        isVerified: false,
        salesCompletedCount: 0,
        repairsCompletedCount: 0,
        portfolio: []
      });
      // onAuthStateChanged will handle the rest
    } catch (error) {
      setAppError(error.message);
      setAppLoading(false);
    }
  };

  const handleLogin = async (email, password) => {
    setAppLoading(true);
    clearAppMessages();
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // onAuthStateChanged will handle the rest
    } catch (error) {
      setAppError(error.message);
      setAppLoading(false);
    }
  };

  const handleLogout = async () => {
    setAppLoading(true);
    try {
      await signOut(auth);
      setCurrentUser(null);
    } catch (error) {
      setAppError(error.message);
    } finally {
      setAppLoading(false);
    }
  };

  const handleUpdateName = async (newName) => {
    clearAppMessages();
    if (!auth.currentUser) {
        setAppError("Not authenticated.");
        return;
    }
    if (newName === currentUser.name) return;
    setAppLoading(true);
    try {
        await updateProfile(auth.currentUser, { displayName: newName });
        const userDocRef = doc(db, "users", auth.currentUser.uid);
        await setDoc(userDocRef, { name: newName }, { merge: true });
        setCurrentUser(prev => ({ ...prev, name: newName }));
        setAppSuccessMessage("Name updated successfully!");
    } catch (error) {
        setAppError(`Name update failed: ${error.message}`);
    } finally {
        setAppLoading(false);
    }
  };

  const handleUpdatePassword = async (newPassword) => {
    clearAppMessages();
    if (!auth.currentUser) {
        setAppError("Not authenticated.");
        return;
    }
    setAppLoading(true);
    try {
        await fbUpdatePassword(auth.currentUser, newPassword);
        setAppSuccessMessage("Password updated successfully. You may need to log in again.");
    } catch (error) {
        setAppError(`Password update failed: ${error.message}. Please log out and log back in to try again.`);
    } finally {
        setAppLoading(false);
    }
  };

  const handleUpdateMerchantProfile = async (profileData) => {
    clearAppMessages();
    if (!auth.currentUser) {
        setAppError("Not authenticated.");
        return;
    }
    setAppLoading(true);
    try {
        const userDocRef = doc(db, "users", auth.currentUser.uid);
        await setDoc(userDocRef, profileData, { merge: true });
        setCurrentUser(prev => ({ ...prev, ...profileData }));
        setAppSuccessMessage("Merchant profile updated successfully!");
    } catch (error) {
        setAppError(`Profile update failed: ${error.message}`);
    } finally {
        setAppLoading(false);
    }
  };

  const handleVerificationSubmit = async (files) => {
    clearAppMessages();
    setAppLoading(true);
    const { dtiPermit, validId } = files;
    const userId = auth.currentUser.uid;

    try {
        const dtiPermitRef = ref(storage, `verificationDocs/${userId}/dti_permit_${dtiPermit.name}`);
        await uploadBytes(dtiPermitRef, dtiPermit);
        const dtiPermitUrl = await getDownloadURL(dtiPermitRef);

        const validIdRef = ref(storage, `verificationDocs/${userId}/valid_id_${validId.name}`);
        await uploadBytes(validIdRef, validId);
        const validIdUrl = await getDownloadURL(validIdRef);

        const userDocRef = doc(db, "users", userId);
        const verificationDocuments = [
            { type: 'DTI_PERMIT', url: dtiPermitUrl, name: dtiPermit.name },
            { type: 'VALID_ID', url: validIdUrl, name: validId.name }
        ];

        await updateDoc(userDocRef, {
            verificationStatus: 'pending',
            verificationDocuments: verificationDocuments,
            verificationRejectionReason: ''
        });

        setCurrentUser(prev => ({ ...prev, verificationStatus: 'pending', verificationDocuments }));
        setAppSuccessMessage("Documents submitted successfully! Your request is pending review.");

    } catch (error) {
        setAppError(`Submission failed: ${error.message}`);
    } finally {
        setAppLoading(false);
    }
  };

  const handleToggleWatchlist = async (listingId) => {
    if (!currentUser) {
        setAppError("You must be logged in to manage your watchlist.");
        return;
    }
    // No need for appLoading here to make it feel snappier.
    clearAppMessages();
    const userDocRef = doc(db, "users", currentUser.uid);
    try {
        const isWatchlisted = currentUser.watchlist?.includes(listingId);
        if (isWatchlisted) {
            // Remove from watchlist
            await updateDoc(userDocRef, {
                watchlist: arrayRemove(listingId)
            });
            setCurrentUser(prev => ({ ...prev, watchlist: prev.watchlist.filter(id => id !== listingId) }));
            setAppSuccessMessage("Removed from watchlist.");
        } else {
            // Add to watchlist
            await updateDoc(userDocRef, {
                watchlist: arrayUnion(listingId)
            });
            setCurrentUser(prev => ({ ...prev, watchlist: [...(prev.watchlist || []), listingId] }));
            setAppSuccessMessage("Added to watchlist.");
        }
    } catch (error) {
        setAppError(`Failed to update watchlist: ${error.message}`);
    }
  };

  const handleDeleteAccount = async () => {
    clearAppMessages();
    const userToDelete = auth.currentUser;
    if (!userToDelete) {
        setAppError("Not authenticated.");
        return;
    }
    setAppLoading(true);
    try {
        await deleteDoc(doc(db, "users", userToDelete.uid));
        await deleteUser(userToDelete);
        setAppSuccessMessage("Account deleted successfully.");
        // onAuthStateChanged will set user to null
    } catch (error) {
        setAppError(`Account deletion failed: ${error.message}. Please log out and log back in to try again.`);
    } finally {
        setAppLoading(false);
    }
  };

  const renderDashboard = () => {
    if (!currentUser) return <Navigate to="/auth" />;
    const commonProps = {
      currentUser,
      onUpdateName: handleUpdateName,
      onUpdatePassword: handleUpdatePassword,
      onDeleteAccount: handleDeleteAccount,
      appLoading, appError, appSuccessMessage, clearAppMessages
    };
    switch (currentUser.role) {
      case 'customer':
        return <CustomerDashboard {...commonProps} />;
      case 'merchant':
        return <MerchantDashboard {...commonProps} />;
      case 'recycler':
        return <RecyclerDashboard {...commonProps} />;
      case 'admin':
        return <AdminDashboard {...commonProps} />;
      default:
        return <div>Unknown role. Please contact support.</div>;
    }
  };

  if (appLoading && !currentUser) {
    return <div className="vh-100 d-flex justify-content-center align-items-center"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  }

  return (
    <Routes>
      <Route path="/auth" element={!currentUser ? <Auth onSignUp={handleSignUp} onLogin={handleLogin} appLoading={appLoading} appError={appError} /> : <Navigate to="/app/dashboard" />} />
      
      <Route path="/app" element={currentUser ? <Layout user={currentUser} onLogout={handleLogout} appLoading={appLoading} theme={theme} toggleTheme={toggleTheme} /> : <Navigate to="/auth" />} >
        <Route path="dashboard" element={renderDashboard()} />
        <Route path="profile" element={
          <UserProfileManager
            user={currentUser}
            onUpdateName={handleUpdateName}
            onUpdatePassword={handleUpdatePassword}
            onDeleteAccount={handleDeleteAccount}
            onUpdateMerchantProfile={handleUpdateMerchantProfile}
            onVerificationSubmit={handleVerificationSubmit}
            appLoading={appLoading}
            appError={appError}
            appSuccessMessage={appSuccessMessage}
            clearAppMessages={clearAppMessages}
          />
        } />
        <Route path="chat" element={<ChatSystem db={db} currentUser={currentUser} />} />
        <Route path="service-request-details/:serviceRequestId" element={<ServiceRequestDetailsView currentUser={currentUser} />} />
        <Route path="dispute/:disputeId" element={<DisputeResolutionCenter currentUser={currentUser} db={db} />} />
        <Route path="dispute/:disputeId" element={<DisputeResolutionCenter currentUser={currentUser} db={db} />} />

        {/* Customer Routes */}
        <Route path="create-listing" element={currentUser?.role === 'customer' ? <CreateDeviceListing currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="my-listings" element={currentUser?.role === 'customer' ? <MyListingsDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="view-listing-offers/:listingId" element={currentUser?.role === 'customer' ? <ViewListingOffers currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="browse-merchants" element={currentUser?.role === 'customer' ? <BrowseMerchants currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="view-merchant-profile/:merchantId" element={currentUser?.role === 'customer' ? <ViewMerchantProfile currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="view-customer-profile/:customerId" element={(currentUser?.role === 'merchant' || currentUser?.role === 'admin') ? <ViewCustomerProfile currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="service-request-fix-phone" element={currentUser?.role === 'customer' ? <FixPhoneForm currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="service-request-sell-broken-phone" element={currentUser?.role === 'customer' ? <SellBrokenPhoneForm currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="customer-orders" element={currentUser?.role === 'customer' ? <CustomerOrdersDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="my-watchlist" element={currentUser?.role === 'customer' ? <MyWatchlist currentUser={currentUser} onToggleWatchlist={handleToggleWatchlist} /> : <Navigate to="/app/dashboard" />} />
        <Route path="browse-b2c-listings" element={currentUser?.role === 'customer' ? <BrowseB2CListings currentUser={currentUser} onToggleWatchlist={handleToggleWatchlist} /> : <Navigate to="/app/dashboard" />} />
        <Route path="b2c-listing-details/:listingId" element={currentUser?.role === 'customer' ? <B2CListingDetailsView currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />

        {/* Merchant Routes */}
        <Route path="browse-c2b-listings" element={currentUser?.role === 'merchant' ? <BrowseDeviceListings currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="my-offers" element={currentUser?.role === 'merchant' ? <MyOffersDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="inventory" element={currentUser?.role === 'merchant' ? <InventoryDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="inventory-details/:inventoryId" element={currentUser?.role === 'merchant' ? <InventoryItemDetailsView currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="inventory/add" element={currentUser?.role === 'merchant' ? <AddItemToInventory currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="inventory-aging-report" element={currentUser?.role === 'merchant' ? <InventoryAgingReport currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="part-details/:partId" element={currentUser?.role === 'merchant' ? <PartDetailsView currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="sales" element={currentUser?.role === 'merchant' ? <SalesDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="disposal/create" element={currentUser?.role === 'merchant' ? <CreateDisposalRequest currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="disposal/select-recyclers/:lotId" element={currentUser?.role === 'merchant' ? <SelectRecyclers currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="disposal-requests" element={currentUser?.role === 'merchant' ? <DisposalRequestsDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="disposal-request/:lotId" element={<DisposalRequestDetailsView currentUser={currentUser} />} />
        <Route path="recycled-item-details/:recycledItemId" element={<RecycledItemDetailsView currentUser={currentUser} />} />

        {/* Recycler Routes */}
        <Route path="recycler/dashboard" element={<RecyclerDashboard currentUser={currentUser} />} />
        <Route path="recycler/disposal-requests" element={currentUser?.role === 'recycler' ? <BrowseDisposalRequests currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        <Route path="recycler/disposal-request/:lotId" element={currentUser?.role === 'recycler' ? <RecyclerDisposalRequestDetailsView currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />
        
        {/* Admin Routes */}
        <Route path="admin-dashboard" element={currentUser?.role === 'admin' ? <AdminDashboard currentUser={currentUser} /> : <Navigate to="/app/dashboard" />} />

      </Route>
      
      <Route path="*" element={<Navigate to={currentUser ? "/app/dashboard" : "/auth"} />} />
    </Routes>
  );
}

export default App;