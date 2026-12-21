import React from "react"
import { useState, useEffect } from "react"
import { Button } from "./ui/button"
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "./ui/card"
import { Input } from "./ui/input"
import { Label } from "./ui/label"
import api from "../src/Services/Api";
import { signInWithGoogle, signInWithApple } from "../src/Services/socialAuth";
import { Capacitor } from "@capacitor/core";
import { useAuth } from "../src/cmponents/Auth/AuthContext/Context";
import { FaApple } from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";

import { Eye, EyeOff } from "lucide-react"
import AppSnackbar, { notifySnackbar } from "./ui/app-snackbar";



// 🧠 Helper to read cookie
const getCookie = (name) => {
  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) return parts.pop().split(';').shift()
  return ""
}

const RegistrationForm = () => {
  const [formData, setFormData] = useState({
    First_name: "",
    Sur_name: "",
    username: "",
    email: "",
    password: "",
    password2: "",
    referral_code: ""
  })

  const navigate = useNavigate()
  const { refreshAuth } = useAuth()
  const isAndroid = Capacitor.getPlatform() === "android"
  const [socialProviders, setSocialProviders] = useState({ google: false, apple: false })
  const [csrfToken, setCsrfToken] = useState("")
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [passwordError, setPasswordError] = useState("")

  useEffect(() => {
    api.get("/api/auth/providers/")
      .then(({ data }) => setSocialProviders({ google: Boolean(data?.google), apple: Boolean(data?.apple) }))
      .catch(() => setSocialProviders({ google: false, apple: false }))
  }, [])

  // 🔐 Fetch CSRF token cookie on mount
  useEffect(() => {
    api.get("/api/get-csrf-token/")
      .then(({ data }) => {
        const token = data?.csrfToken || getCookie("csrftoken")
        setCsrfToken(token)
      })
      .catch(err => console.error("CSRF fetch error:", err))
  }, [])

  // Replace old message & error state with snackbar state:
  const [snackbar, setSnackbar] = useState({
    open: false,
    severity: "success", // "success" | "error"
    message: ""
  });

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))

    if (name === "password" || name === "password2") {
      setPasswordError("")
    }
  }

  const completeSocialSignIn = async (provider) => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = provider === "google" ? await signInWithGoogle() : await signInWithApple();
      if (result?.redirecting) return;
      const authData = await refreshAuth();
      if (!authData?.isAuthenticated || !authData?.user) {
        throw new Error(`${provider === "google" ? "Google" : "Apple"} sign-in completed, but your Maa Mara session could not be confirmed.`);
      }
      navigate("/", { replace: true });
    } catch (err) {
      const errorMsg = err?.message || `Unable to complete ${provider} sign-in. Please try again.`;
      setError(errorMsg);
      setSnackbar({ open: true, severity: "error", message: errorMsg });
    } finally {
      setLoading(false);
    }
  }

  const handleGoogleLogin = () => completeSocialSignIn("google");
  const handleAppleLogin = () => completeSocialSignIn("apple");

  const isStrongPassword = (password) =>
    password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    setMessage("")

    if (!isStrongPassword(formData.password)) {
      const errorMsg = "Password must be at least 12 characters and include uppercase, lowercase, a number, and a special character."
      setPasswordError(errorMsg)
      setSnackbar({ open: true, severity: "error", message: errorMsg })
      setLoading(false)
      return
    }

    if (formData.password !== formData.password2) {
      const errorMsg = "Passwords do not match."
      setPasswordError(errorMsg)
      setSnackbar({ open: true, severity: "error", message: errorMsg })
      setLoading(false)
      return
    }

    try {
      let token = csrfToken
      if (!token) {
        const csrfResponse = await api.get("/api/get-csrf-token/")
        token = csrfResponse.data?.csrfToken || getCookie("csrftoken")
        setCsrfToken(token)
      }

      const { data } = await api.post(
        "/api/register/",
        new URLSearchParams(formData),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "X-CSRFToken": token,
          },
          withCredentials: true,
        }
      )

      if (data.success) {
        setMessage(data.message)
        notifySnackbar(data.message, "success")
        const email = encodeURIComponent(formData.email.trim().toLowerCase())
        const expiresAt = data.expires_at ? `&expiresAt=${encodeURIComponent(data.expires_at)}` : ""
        navigate(`/verify-otp?email=${email}${expiresAt}`)
      } else {
        const errorMsg = data.message || "Registration failed."
        setError(errorMsg)
        setSnackbar({ open: true, severity: "error", message: errorMsg })
      }
    } catch (err) {
      console.error("Registration error:", err)
      const errorMsg = err.response?.data?.message || err.response?.data?.error || "Something went wrong. Please try again."
      setError(errorMsg)
      setSnackbar({ open: true, severity: "error", message: errorMsg })
    } finally {
      setLoading(false)
    }
  }
  // Handle close/open snackbar
  const handleSnackbarClose = () => {
    setSnackbar(prev => ({ ...prev, open: false }));
  }

  // set see password hide password
  const [showPassword, setShowPassword] = useState(false)

  return (
    <>
      <div>
        <div className="flex justify-center mm-auth-brand">
          <div className="flex gap-4 items-center">
            <img src="/maamara-brand-artwork.svg" alt="Maa Mara Market" className="h-7 w-7 rounded-md object-contain" />
            <h2 className="text-lg">Maamara Market</h2>
          </div>
        </div>
        <Card className="mm-auth-card max-w-md mx-auto mt-10">
          <CardHeader className="mm-auth-header">
            <CardTitle className="mm-auth-title text-2xl">Create your account</CardTitle>
            <p className="mm-auth-subtitle text-sm">Join Maa Mara Market and discover local makers and products.</p>
          </CardHeader>

          <CardContent>
            {message && <p className="text-green-600 mb-4 mm-auth-success">{message}</p>}
            {error && <p className="text-red-600 mb-4 mm-auth-error">{error}</p>}

            <form onSubmit={handleSubmit} className="mm-auth-form space-y-4">
                {[
                    { label: "First Name", name: "First_name" },
                    { label: "Surname", name: "Sur_name" },
                    { label: "Username", name: "username" },
                    { label: "Email", name: "email", type: "email" },
                    { label: "Password", name: "password" },
                    { label: "Confirm Password", name: "password2" },
                    { label: "Referral Code (optional)", name: "referral_code" }
                  ].map(({ label, name, type = "text" }) => (
                    <div key={name}>
                      <Label htmlFor={name}>{label}</Label>
                      {(name === "password" || name === "password2") ? (
                        <div className="relative">
                          <Input className="mm-auth-input" id={name} name={name} type={showPassword ? "text" : "password"} value={formData[name]} onChange={handleChange} autoComplete="new-password" required={name !== "referral_code"} />
                          <button type="button" onClick={() => setShowPassword((prev) => !prev)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700">
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      ) : (
                        <Input className="mm-auth-input" id={name} name={name} type={type} value={formData[name]} onChange={handleChange} required={name !== "referral_code"} />
                      )}
                      {name === "password" && <p className="text-xs text-muted-foreground mt-1">Use at least 12 characters with uppercase, lowercase, a number, and a special character.</p>}
                      {name === "password2" && passwordError && <p className="text-xs text-red-600 mt-1">{passwordError}</p>}
                    </div>
                  ))}
                <Button type="button" variant="outline" className="mm-auth-google w-full flex items-center justify-center gap-2 rounded-full" onClick={handleGoogleLogin} disabled={!socialProviders.google || loading}>
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.658 32.659 29.271 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.957 3.043l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.651-.389-3.917z"/><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 16.108 18.961 12 24 12c3.059 0 5.842 1.154 7.957 3.043l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.254 0-9.657-3.657-11.284-8.583l-6.54 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-1.11 3.109-3.41 5.615-6.094 7.19l.002-.001 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.651-.389-3.917z"/></svg>
                  Continue with Google
                </Button>
                {!isAndroid && socialProviders.apple && (
                  <Button type="button" variant="outline" className="mm-auth-apple w-full flex items-center justify-center gap-2 rounded-full" onClick={handleAppleLogin} disabled={loading}>
                    <FaApple size={18} aria-hidden="true" />
                    Continue with Apple
                  </Button>
                )}
                <div className="relative my-2 flex items-center"><span className="h-px flex-1 bg-[#e6e3de]" /><span className="px-3 text-xs text-[#6f6a63]">or continue with email</span><span className="h-px flex-1 bg-[#e6e3de]" /></div>
                <div className="flex justify-center items-center w-full"><Button type="submit" disabled={loading} className="primary-button w-full">{loading ? "Registering..." : "Continue with email"}</Button></div>
              </form>

          <CardFooter>
            <p className="text-xs text-muted-foreground mm-auth-legal">
              By registering you agree to our <Link to="/terms" className="underline">Terms of Service</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>. MaamaraMarket.com All rights reserved.
            </p>
          </CardFooter>
          </CardContent>
        </Card>

        {/* MUI Snackbar */}
        <AppSnackbar open={snackbar.open} message={snackbar.message} severity={snackbar.severity} onClose={handleSnackbarClose} autoHideDuration={6000} />
      </div>
    </>
  )
}

export default RegistrationForm
