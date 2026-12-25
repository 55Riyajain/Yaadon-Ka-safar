import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { Button } from '../components/Button';
import { FAMILY_IMAGES } from '../data/familyMembers';

export function Signup({ onSignup }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Please choose a password with at least 6 characters.');
      return;
    }
    setError('');
    onSignup?.(name.trim(), email.trim());
    navigate('/create-space');
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <header className="h-16 px-5 sm:px-8 border-b border-sand-border flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-umber hover:text-espresso transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
        <Link to="/" className="font-serif text-xl text-espresso">
          Yaadon Ka Safar
        </Link>
        <div className="w-24 hidden sm:block" />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-10">
        <div className="w-full max-w-[980px] card-heirloom rounded-3xl overflow-hidden grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 relative hidden lg:flex flex-col justify-end min-h-[540px] bg-parchment">
            <img
              src={FAMILY_IMAGES.grandmotherKitchen}
              alt="Grandmother and granddaughter smiling together in a sunlit heritage kitchen"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="relative z-10 bg-gradient-to-t from-[#241810]/90 via-[#241810]/50 to-transparent p-8 pt-24 text-warm-white">
              <p className="text-xs text-warm-white/80 mb-2">Start preserving</p>
              <p className="font-serif text-2xl leading-snug">
                Every recipe, laugh, and afternoon tale deserves a home across generations.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
            <p className="text-xs text-sienna font-medium mb-2">Create Account</p>
            <h1 className="font-serif text-3xl text-espresso font-medium">
              Begin your family’s archive
            </h1>
            <p className="text-sm text-umber mt-2 mb-7">
              Set up your local profile first, then name your family space.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="signup-name" className="block text-sm font-medium text-espresso mb-1.5">
                  Full Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Riya Verma"
                  className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                />
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-sm font-medium text-espresso mb-1.5">
                  Email Address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                />
              </div>

              <div>
                <label htmlFor="signup-password" className="block text-sm font-medium text-espresso mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-4 py-2.5 pr-11 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-taupe hover:text-espresso cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <Button type="submit" variant="primary" size="lg" className="w-full mt-2">
                Create Account & Continue
              </Button>
            </form>

            <p className="mt-6 pt-5 border-t border-sand-border text-sm text-taupe">
              Already have a family space?{' '}
              <Link to="/login" className="text-sienna font-medium hover:underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Signup;
