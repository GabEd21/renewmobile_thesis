import React from 'react';
import { Navigate } from 'react-router-dom';

// This component is now deprecated.
// The functionality has been merged into the more comprehensive ServiceRequestDetailsView.
// Any routes pointing here should be redirected.
function MerchantOfferDetailsView() {
  return <Navigate to="/app/my-offers" replace />;
}

export default MerchantOfferDetailsView;