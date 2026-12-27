import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { IonIcon } from "@ionic/react";
import {
  logoYoutube, logoInstagram, logoPinterest, logoX,
  logoFacebook, logoTiktok, locationOutline,
} from "ionicons/icons";
import Visa from "../../../../../src/assets/securePayments/visa.png";
import Mastercard from "../../../../../src/assets/securePayments/master-card.png";
import Discover from "../../../../../src/assets/securePayments/discover.png";
import Mpesa from "../../../../../src/assets/securePayments/mpesa.png";
import Paypal from "../../../../../src/assets/securePayments/paypal.png";
import DHL from "../../../../../src/assets/partnaship/DHL.png";
import FedEx from "../../../../../src/assets/partnaship/fedex.png";
import WellsFargo from "../../../../../src/assets/partnaship/wellfargo.jpeg";
import { useAuth } from "../../../../cmponents/Auth/AuthContext/Context";
import { useCurrency } from "../../Customer/DesktopView/Main/Currency/CurrencyContext";

// Shown in the footer for whichever currency the shopper picked in the header.
const CURRENCY_REGIONS = {
  KES: { flag: "🇰🇪", region: "Kenya" },
  USD: { flag: "🇺🇸", region: "United States" },
  EUR: { flag: "🇪🇺", region: "Europe" },
  GBP: { flag: "🇬🇧", region: "United Kingdom" },
};
import api from "../../../../Services/Api";
import { useSiteContact, phoneHref, mailHref } from "../../../../Services/siteContent";
import AppSnackbar from "../../../../../components/ui/app-snackbar";
import "./footer.css";

const Footer = () => {
  const year = new Date().getFullYear();
  const { currency = "KES" } = useCurrency() || {};
  const regionInfo = CURRENCY_REGIONS[currency] || { flag: "", region: currency };
  const contact = useSiteContact();
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const isAdmin = user?.role === "admin";
  const isVendor = user?.role === "vendor";
  const canBecomeVendor = isAuthenticated && !isAdmin && !isVendor;

  const handleSnackbarClose = () => setSnackbar((prev) => ({ ...prev, open: false }));

  const handleBecomeVendor = async (event) => {
    event.preventDefault();

    if (!isAuthenticated) {
      navigate("/customer-login", { state: { from: "/vendor-register-form" } });
      return;
    }

    navigate("/vendor-register-form");
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const handleSubscribe = async () => {
    const value = email.trim();
    if (!newsletterConsent) {
      setSnackbar({ open: true, severity: "warning", message: "Please confirm that you want to receive marketing emails." });
      return;
    }
    if (!value) {
      setSnackbar({ open: true, severity: "warning", message: "Please enter your email address." });
      return;
    }
    try {
      setLoading(true);
      const response = await api.post("/api/newsletter/subscribe/", { email: value, consent: true, source: "website-footer" });
      setSnackbar({ open: true, severity: "success", message: response.data?.message || "Subscribed successfully." });
      setEmail("");
      setNewsletterConsent(false);
    } catch (error) {
      console.error("Newsletter subscription failed:", error);
      setSnackbar({ open: true, severity: "error", message: "Subscription failed. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <footer className="mm-footer">
      <div className="mm-footer-inner mm-container">
        <div className="mm-footer-grid">
          <div className="mm-footer-brand">
            <div>
              <div className="logo xxs:-mt-0 xxs:relative xxs:-top-0 lg:mt-0 lg:top-0">
                <a href="/">Maa <span className="it-name">Mara</span> <span className="mkrt">Market</span></a>
              </div>
            </div>
            <p className="mm-footer-muted">
              Discover handmade goods, African design, everyday essentials and independent sellers from across the marketplace.
            </p>
            {contact.location && <p className="mm-footer-contact"><IonIcon icon={locationOutline} aria-hidden="true" />{contact.location}</p>}
            {contact.email && <a href={mailHref(contact.email)}>{contact.email}</a>}
            {contact.phone && <a href={phoneHref(contact.phone)}>{contact.phone}</a>}
            <div className="mm-footer-socials" aria-label="Social media">
              <button type="button" aria-label="Facebook"><IonIcon icon={logoFacebook} /></button>
              <button type="button" aria-label="X"><IonIcon icon={logoX} /></button>
              <button type="button" aria-label="YouTube"><IonIcon icon={logoYoutube} /></button>
              <button type="button" aria-label="Instagram"><IonIcon icon={logoInstagram} /></button>
              <button type="button" aria-label="Pinterest"><IonIcon icon={logoPinterest} /></button>
              <button type="button" aria-label="TikTok"><IonIcon icon={logoTiktok} /></button>
            </div>
          </div>

          <div className="mm-footer-links">
            <div>
              <h3>Company</h3>
              <Link to="/about-us">About Us</Link>
              {contact.email ? <a href={mailHref(contact.email, "Contact Maa Mara Market")}>Contact us</a> : <Link to="/support">Contact us</Link>}
              <Link to="/customer-order">Order History</Link>
              <Link to="/request-returns">Return Policy &amp; Returns</Link>
              {contact.email ? <a href={mailHref(contact.email, "Shipping Question")}>Shipping</a> : <Link to="/support">Shipping</Link>}
              <Link to="/careers/jobs">Career</Link>
              <Link to="/faq">Frequently Asked Questions</Link>
            </div>

            <div>
              <h3>Shop</h3>
              <Link to="/list">All products</Link>
              <Link to="/filter-category?section=organic">Organic</Link>
              <Link to="/blogs">Journal</Link>
              <Link to="/filter-category">Featured</Link>
              <Link to="/shopping-cart">Cart</Link>
            </div>

            <div>
              <h3>Account</h3>
              <Link to="/user-account">My account</Link>
              <Link to="/profile">Profile</Link>
              {isAuthenticated ? (
                <button type="button" className="mm-footer-action-link mm-footer-logout" onClick={handleLogout}>
                  Log out
                </button>
              ) : (
                <>
                  <Link to="/customer-login">Sign in</Link>
                </>
              )}
            </div>

            <div>
              <h3>Help</h3>
              {canBecomeVendor && (
                <button type="button" className="mm-footer-action-link" onClick={handleBecomeVendor}>
                  Become a vendor
                </button>
              )}
              <Link to="/send-invitation">Invite friends</Link>
              <Link to="/messages">Chat with us</Link>
              <Link to="/support">Support</Link>
              <Link to="/support">Help</Link>
            </div>

            {isAuthenticated && (isAdmin || isVendor) && (
              <div>
                <h3>Dashboard</h3>
                <Link to={isAdmin ? "/admin-dashboard" : "/vendors-dashboard"}>Dashboard</Link>
              </div>
            )}
          </div>

          <div className="mm-footer-subscribe">
            <h3>Stay in the loop</h3>
            <p className="mm-footer-muted">Get new arrivals, marketplace stories and occasional offers.</p>
            <form className="mm-footer-subscribe-form" onSubmit={(event) => { event.preventDefault(); handleSubscribe(); }}>
              <label className="mm-footer-consent"><input type="checkbox" checked={newsletterConsent} onChange={(event) => setNewsletterConsent(event.target.checked)} required /><span>I agree to receive marketing emails from Maa Mara Market. I can unsubscribe at any time.</span></label>
              <div className="mm-footer-subscribe-row">
                <input type="email" placeholder="Email address" aria-label="Email address" value={email}
                  onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
                <button type="submit" disabled={loading || !newsletterConsent}>{loading ? "Joining…" : "Join"}</button>
              </div>
            </form>
            <div className="mm-footer-payment-group">
              <span>Secure payments</span>
              <div><img src={Visa} alt="Visa" /><img src={Mastercard} alt="Mastercard" /><img src={Discover} alt="Discover" /><img src={Mpesa} alt="M-Pesa" /><img src={Paypal} alt="PayPal" /></div>
            </div>
            <div className="mm-footer-payment-group">
              <span>Delivery partners</span>
              <div><img src={DHL} alt="DHL" /><img src={FedEx} alt="FedEx" /><img src={WellsFargo} alt="Wells Fargo" /></div>
            </div>
          </div>
        </div>

        <div className="mm-footer-bottom">
          <span>© {year} Maa Mara Market. All rights reserved.</span>
          <div><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link><span>{regionInfo.flag} {regionInfo.region} · English</span><span>{currency}</span></div>
        </div>
      </div>

      <AppSnackbar open={snackbar.open} message={snackbar.message} severity={snackbar.severity} onClose={handleSnackbarClose} autoHideDuration={3000} />
    </footer>
  );
};

export default Footer;
