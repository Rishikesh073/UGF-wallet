import { useState, useEffect, useRef } from "react";

export default function NotificationBell({ auth, onNavigateAuctions }) {
  const {
    isConnected,
    walletLower,
    user,
    authenticated,
    authBusy,
    authError,
    signIn,
    updateDisplayName,
    signOut,
    notifications,
    unreadCount,
    markAllRead,
    notificationPreferences,
    updateNotificationPreferences,
  } = auth;

  const [open, setOpen] = useState(false);
  const [nameInput, setNameInput] = useState(user?.display_name || "");
  const dialogRef = useRef(null);

  useEffect(() => {
    setNameInput(user?.display_name || "");
  }, [user?.display_name]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleOpen = () => {
    setOpen(true);
    if (unreadCount > 0) markAllRead();
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="ugf-btn ugf-btn-outline ugf-btn-sm relative"
        aria-label={`Notifications and account (${unreadCount} unread)`}
      >
        <span>{user?.display_name ? `@${user.display_name}` : "Alerts"}</span>
        {unreadCount > 0 && (
          <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-accent-pink text-white">
            {unreadCount}
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="notif-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
      >
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 id="notif-dialog-title" className="text-[26px] font-extrabold m-0 leading-tight">
                Account &amp; Live Alerts
              </h3>
              <p className="text-sm text-ink/70 m-0 mt-1">
                {walletLower ? `${walletLower.slice(0, 8)}…${walletLower.slice(-6)}` : "Browse community auctions"}
              </p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="ugf-btn ugf-btn-outline ugf-btn-sm">
              Close
            </button>
          </div>

          {/* Customer Profile / Wallet Sign-In */}
          <div className="rounded-2xl bg-lavender p-4 space-y-3">
            {!isConnected ? (
              <p className="text-sm font-semibold m-0">
                Connect your wallet in the Wallet or Mint tab to sign in and receive personal outbid alerts.
              </p>
            ) : !authenticated ? (
              <div className="space-y-2">
                <p className="text-sm font-bold m-0">Sign in with your wallet (0 gas) to save your profile</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Optional display name (e.g. rishi)"
                    className="flex-1 min-w-[180px]"
                  />
                  <button
                    type="button"
                    onClick={() => signIn(nameInput)}
                    disabled={authBusy}
                    className="ugf-btn ugf-btn-dark ugf-btn-sm"
                  >
                    {authBusy ? "Signing…" : "Sign in"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold">
                    Signed in {user?.display_name ? `as @${user.display_name}` : ""}
                  </span>
                  <button type="button" onClick={signOut} className="ugf-btn ugf-btn-outline ugf-btn-sm">
                    Sign out
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Update display name"
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => updateDisplayName(nameInput)}
                    disabled={authBusy}
                    className="ugf-btn ugf-btn-dark ugf-btn-sm"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {authError && <p className="text-xs font-semibold text-marker m-0">{authError}</p>}
          </div>

          <details className="rounded-2xl bg-surface-input p-4">
            <summary className="cursor-pointer text-sm font-extrabold">Notification preferences</summary>
            <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
              {[
                ["community", "New community auctions"],
                ["bids", "New bids on my auctions"],
                ["outbid", "Outbid alerts"],
                ["settled", "Settlement updates"],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notificationPreferences?.[key] !== false}
                    onChange={(e) => updateNotificationPreferences({ [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </details>

          {/* Notifications Feed */}
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-ink/70 m-0">
                Recent Community &amp; Bid Alerts
              </h4>
              {notifications.length > 0 && (
                <button type="button" onClick={markAllRead} className="text-xs font-bold underline cursor-pointer">
                  Mark read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="text-sm text-ink/65 py-4 m-0">
                No alerts yet. When anyone lists an NFT or outbids you, it will appear here live.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl p-3 flex items-center justify-between gap-3 ${
                    n.is_unread ? "bg-yellow" : "bg-surface-input"
                  }`}
                >
                  <div className="text-sm">
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-white/80 mr-2">
                      {n.message?.startsWith("New bid received")
                        ? "BID RECEIVED"
                        : n.type.replaceAll("_", " ")}
                    </span>
                    <span className="font-semibold">{n.message}</span>
                  </div>
                  {n.auction_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onNavigateAuctions(n.auction_id, n);
                      }}
                      className="ugf-btn ugf-btn-dark ugf-btn-sm shrink-0"
                    >
                      View
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
