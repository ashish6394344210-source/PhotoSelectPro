import React, { useState } from 'react';
import { ArrowRight, Check, Camera, Globe, Instagram, MapPin, Phone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GENERATED_ASSETS, PhotographerProfile } from '../types';
import { updatePhotographerProfile } from '../lib/firestoreService';

interface ProfileSetupWizardProps {
  profile: PhotographerProfile;
  onComplete: (updated: PhotographerProfile) => void;
}

export function ProfileSetupWizard({ profile, onComplete }: ProfileSetupWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [photographerName, setPhotographerName] = useState(profile.photographerName || '');
  const [studioName, setStudioName] = useState(profile.studioName || '');
  const [businessDescription, setBusinessDescription] = useState(profile.businessDescription || '');
  const [profilePictureUrl, setProfilePictureUrl] = useState(
    profile.profilePictureUrl || GENERATED_ASSETS.photographerAvatar
  );
  const [studioLogoUrl, setStudioLogoUrl] = useState(profile.studioLogoUrl || '');
  const [email, setEmail] = useState(profile.email || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp || '');
  const [studioAddress, setStudioAddress] = useState(profile.studioAddress || '');
  const [website, setWebsite] = useState(profile.website || '');
  const [instagramUrl, setInstagramUrl] = useState(profile.instagramUrl || '');

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photographerName.trim() || !studioName.trim()) {
      setError('Photographer Name and Studio Name are required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updates = {
        photographerName: photographerName.trim(),
        studioName: studioName.trim(),
        businessDescription: businessDescription.trim(),
        profilePictureUrl: profilePictureUrl.trim(),
        studioLogoUrl: studioLogoUrl.trim(),
        email: email.trim() || profile.email,
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        studioAddress: studioAddress.trim(),
        website: website.trim(),
        instagramUrl: instagramUrl.trim(),
        onboardingCompleted: true,
      };
      await updatePhotographerProfile(profile.uid, updates);
      onComplete({
        ...profile,
        ...updates,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save studio profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] flex flex-col justify-center py-12 px-6">
      <div className="max-w-2xl w-full mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <BrandLogo size="md" />
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
            Step {step} of 3
          </span>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1 rounded-full transition-colors ${
                s <= step ? 'bg-[#C6A87C]' : 'bg-neutral-200 dark:bg-neutral-800'
              }`}
            />
          ))}
        </div>

        <form
          onSubmit={handleFinish}
          className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-1">
            <h1 className="font-serif text-3xl font-semibold">
              {step === 1
                ? 'Studio Identity'
                : step === 2
                  ? 'Branding & Client Gallery Header'
                  : 'Contact & Social Channels'}
            </h1>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {step === 1
                ? 'Tell clients who is behind the lens. Your studio name appears on every private gallery.'
                : step === 2
                  ? 'Customize your photographer portrait and studio logo displayed at the top of client galleries.'
                  : 'Add WhatsApp and studio links so clients can reach you effortlessly.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Photographer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={photographerName}
                    onChange={(e) => setPhotographerName(e.target.value)}
                    placeholder="e.g. Aarav Malhotra"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Studio Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    placeholder="e.g. Atelier Lumière Weddings"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Business Description
                </label>
                <textarea
                  rows={4}
                  value={businessDescription}
                  onChange={(e) => setBusinessDescription(e.target.value)}
                  placeholder="Fine-art wedding and editorial portrait studio specializing in destination celebrations..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {/* Live Client Header Preview */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#0D0D0F] text-[#F5F5F3] p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {studioLogoUrl ? (
                    <img
                      src={studioLogoUrl}
                      alt={studioName}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover border border-[#C6A87C]/40"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-[#1A1A1F] border border-[#C6A87C]/40 flex items-center justify-center">
                      <Camera className="w-5 h-5 text-[#C6A87C]" />
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] tracking-[0.18em] text-[#C6A87C]">
                      Client Gallery Branding Preview
                    </p>
                    <p className="font-serif text-xl font-semibold">{studioName || 'Your Studio Name'}</p>
                  </div>
                </div>
                <img
                  src={profilePictureUrl || GENERATED_ASSETS.photographerAvatar}
                  alt={photographerName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-neutral-700"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Profile Picture URL
                </label>
                <input
                  type="url"
                  value={profilePictureUrl}
                  onChange={(e) => setProfilePictureUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Studio Logo URL (optional)
                </label>
                <input
                  type="url"
                  value={studioLogoUrl}
                  onChange={(e) => setStudioLogoUrl(e.target.value)}
                  placeholder="https://yourstudio.com/logo.png"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Studio Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-neutral-400" /> Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-neutral-400" /> Studio Address
                  </label>
                  <input
                    type="text"
                    value={studioAddress}
                    onChange={(e) => setStudioAddress(e.target.value)}
                    placeholder="City, Country"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-neutral-400" /> Website
                  </label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yourstudio.com"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Instagram className="w-3.5 h-3.5 text-neutral-400" /> Instagram URL
                  </label>
                  <input
                    type="url"
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    placeholder="https://instagram.com/yourstudio"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-neutral-200 dark:border-neutral-800">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-4 py-2 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
              >
                Back
              </button>
            ) : (
              <span className="text-xs text-neutral-500">Editable anytime in My Profile</span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && (!photographerName.trim() || !studioName.trim())) {
                    setError('Please enter both your Photographer Name and Studio Name.');
                    return;
                  }
                  setError(null);
                  setStep((s) => (s === 1 ? 2 : 3));
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving Studio...' : 'Launch Studio Dashboard'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
