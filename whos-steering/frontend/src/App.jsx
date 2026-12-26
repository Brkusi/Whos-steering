import AmbientLighting, {ShopLighting} from './pages/AmbientLighting';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { CartProvider, AuthProvider } from './context';
import Nav from './components/Nav';
import Footer from './components/Footer';
import BrandLoader from './components/BrandLoader';
import RouteErrorBoundary from './components/RouteErrorBoundary';
import './index.css';
import './experience.css';
import './pages/SeoLanding.css';
import SeoManager from './components/SeoManager';
import { RouteExperience } from './components/Experience';

import { lazy, Suspense } from 'react';
const ResumeBuild = lazy(() => import('./pages/ResumeBuild'));
const SeoLanding = lazy(() => import('./pages/SeoLanding'));
const Home              = lazy(() => import('./pages/Home'));
const Catalog           = lazy(() => import('./pages/Catalog'));
const DigitalCluster = lazy(() => import('./pages/DigitalCluster'));
const MmiThemes = lazy(() => import('./pages/MmiThemes'));
const MmiInstall = lazy(() => import('./pages/MmiInstall'));
const Product           = lazy(() => import('./pages/Product'));
const BuildStart        = lazy(() => import('./pages/BuildStart'));
const InfinitiAirbagModulePreview = lazy(() => import('./pages/InfinitiAirbagPreview'));
const Configure         = lazy(() => import('./pages/Configure'));
const TrackOrder        = lazy(() => import('./pages/TrackOrder'));
const Checkout          = lazy(() => import('./pages/Checkout'));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'));
const CustomOrderConfirmation = lazy(() => import('./pages/CustomOrderConfirmation'));
const Login             = lazy(() => import('./pages/Login'));
const Account           = lazy(() => import('./pages/Account'));
const Review            = lazy(() => import('./pages/Review'));
const Contact           = lazy(() => import('./pages/Contact'));
const Admin             = lazy(() => import('./pages/Admin'));
const TermsOfService    = lazy(() => import('./pages/TermsOfService'));
const PrivacyPolicy     = lazy(() => import('./pages/PrivacyPolicy'));
const ShippingPolicy    = lazy(() => import('./pages/ShippingPolicy'));
const RefundPolicy      = lazy(() => import('./pages/RefundPolicy'));
const PaymentPolicy     = lazy(() => import('./pages/PaymentPolicy'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Nav />
          <a className="skip-link" href="#route-content">Skip to content</a>
          <div id="route-content" tabIndex={-1}>
          <RouteExperience />
          <SeoManager />
          <RouteErrorBoundary>
          <Suspense fallback={<BrandLoader />}>
            <Routes>
              <Route path="/"                   element={<Home />} />
              <Route path="/steering-wheels/:brand/:slug?" element={<SeoLanding />} />
              <Route path="/catalog"            element={<Catalog />} />
              <Route path="/shop/lighting" element={<ShopLighting />} />
              <Route path="/products/symphony-ambient-lighting" element={<AmbientLighting />} />
              <Route path="/products/audi-a6-a7-digital-instrument-cluster" element={<DigitalCluster />} />
              <Route path="/products/audi-mmi-3g-themes" element={<MmiThemes />} />
              <Route path="/products/audi-mmi-3g-themes/install" element={<MmiInstall />} />
              <Route path="/catalog/:id"        element={<Product />} />
              <Route path="/build"              element={<BuildStart />} />
              <Route path="/configure/infiniti-g37-airbag" element={<InfinitiAirbagModulePreview key="g37-airbag" productId="infiniti-g37" />} />
              <Route path="/configure/infiniti-q60-q50-airbag" element={<InfinitiAirbagModulePreview key="new-infiniti-airbag" productId="infiniti-q60-2017-q50-2018" />} />
              <Route path="/configure/infiniti-q50-airbag" element={<InfinitiAirbagModulePreview />} />
              <Route path="/configure"          element={<Configure />} />
              <Route path="/track-order"        element={<TrackOrder />} />
              <Route path="/resume" element={<ResumeBuild />} />
              <Route path="/unsubscribe" element={<ResumeBuild unsubscribe />} />
              <Route path="/checkout"           element={<Checkout />} />
              <Route path="/order-confirmation" element={<OrderConfirmation />} />
              <Route path="/custom-order-confirmation" element={<CustomOrderConfirmation />} />
              <Route path="/login"              element={<Login />} />
              <Route path="/account"            element={<Account />} />
              <Route path="/review"             element={<Review />} />
              <Route path="/contact"            element={<Contact />} />
              <Route path="/admin"              element={<Admin />} />
              {/* Legal pages */}
              <Route path="/terms"              element={<TermsOfService />} />
              <Route path="/privacy"            element={<PrivacyPolicy />} />
              <Route path="/shipping"           element={<ShippingPolicy />} />
              <Route path="/refund-policy"      element={<RefundPolicy />} />
              <Route path="/payment-policy"     element={<PaymentPolicy />} />
              <Route path="*" element={<div className="empty-state"><h1>That page took a wrong turn.</h1><p>Let’s get you back to your next wheel.</p><a className="btn" href="/">Back to the showroom</a></div>} />
            </Routes>
          </Suspense>
          </RouteErrorBoundary>
          </div>
          <Footer />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
