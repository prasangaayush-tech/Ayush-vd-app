import type {AppLanguage} from '../types';

export interface Translations {
  nav: {
    downloader: string;
    history: string;
    settings: string;
  };
  hero: {
    title: string;
    subtitle: string;
  };
  footer: {
    left: string;
    right: string;
  };
  pwa: {
    install: string;
    installApp: string;
    installPwa: string;
    pasteLink: string;
    guideTitle: string;
    guideSubtitle: string;
    iosStep1: string;
    iosStep2: string;
    androidStep1: string;
    androidStep2: string;
    androidStep3: string;
    gotIt: string;
    closeLabel: string;
    offlineMessage: string;
  };
  downloader: {
    supportedPlatforms: string;
    autoDetected: string;
    selectedPrefix: string;
    selectOrPaste: string;
    selectedBadge: string;
    mediaUrlLabel: string;
    urlPlaceholder: string;
    clearUrl: string;
    paste: string;
    checkMedia: string;
    checkingLink: string;
    openCookiesSettings: string;
    outputFormat: string;
    mp4Video: string;
    mp3Audio: string;
    videoQuality: string;
    audioBitrate: string;
    verifiedFromSource: string;
    inspectForSizes: string;
    unavailable: string;
    ready: string;
    downloadInProgress: string;
    downloadButton: string;
    convertingMerging: string;
    savedToDownloads: string;
    cancel: string;
    retryDownload: string;
    saveFileAgain: string;
    addCookiesInSettings: string;
    clipboardEmpty: string;
    clipboardBlocked: string;
    enterValidFirst: string;
    enterValidBeforeDownload: string;
    videoQualUnavailable: string;
    audioQualUnavailable: string;
    unableToInspect: string;
    networkInspectError: string;
    couldNotStart: string;
    networkStartError: string;
    upToLabel: string;
    audioLabel: string;
    directMediaFile: string;
    webMediaLink: string;
    morePlatformsNote: string;
    multiEngineStatusButton: string;
    enginePanelTitle: string;
    engineStatusLabel: string;
    currentEngineLabel: string;
    fallbackStatusLabel: string;
    engineOnline: string;
    fallbackReady: string;
    fallbackOff: string;
    fallbackTriggered: string;
    autoStandby: string;
    retryAttemptLabel: string;
    noVideoStreams: string;
    noAudioStreams: string;
  };
  history: {
    title: string;
    subtitle: string;
    clearAll: string;
    confirmClear: string;
    cancel: string;
    emptyTitle: string;
    emptyBody: string;
    saveFile: string;
    openLink: string;
    share: string;
    remove: string;
    copiedLink: string;
    statusCompleted: string;
    statusFailed: string;
    statusCanceled: string;
  };
  settings: {
    title: string;
    subtitle: string;
    languageSectionTitle: string;
    languageSectionDesc: string;
    englishLabel: string;
    sinhalaLabel: string;
    appearanceTitle: string;
    appearanceDesc: string;
    darkThemeSurface: string;
    darkNavy: string;
    obsidianBlack: string;
    defaultFormat: string;
    defaultVideoQuality: string;
    defaultAudioBitrate: string;
    verificationTitle: string;
    verificationDesc: string;
    cookiesLabel: string;
    importTxt: string;
    clearCookies: string;
    proxyLabel: string;
    storageTitle: string;
    storageDesc: string;
    downloadHistoryLabel: string;
    savedEntries: string;
    clearHistory: string;
    confirm: string;
    cancel: string;
    aboutButtonTitle: string;
    aboutButtonSubtitle: string;
    aboutDialogTitle: string;
    aboutCompanyMessageLine1: string;
    aboutCompanyMessageLine2: string;
    aboutCompanyMessageLine3: string;
    aboutAppNameLabel: string;
    aboutVersionLabel: string;
    aboutDeveloperLabel: string;
    close: string;
    cookiesSizeError: string;
    cookiesLoadedNotice: string;
    cookiesClearedNotice: string;
    historyClearedNotice: string;
    engineSectionTitle: string;
    engineSectionDesc: string;
    autoFallbackLabel: string;
    autoFallbackHint: string;
    enabledLabel: string;
    disabledLabel: string;
    engineModeLabel: string;
    engineModeAuto: string;
    engineModePrimary: string;
    serverEnginesLabel: string;
    apiServerNote: string;
    resetSettingsTitle: string;
    resetSettingsDesc: string;
    resetSettingsButton: string;
    settingsResetNotice: string;
    refreshEngines: string;
    refreshingEngines: string;
    enginesRefreshedNotice: string;
    soundEffectsLabel: string;
    soundOnLabel: string;
    soundOffLabel: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  en: {
    nav: {
      downloader: 'Downloader',
      history: 'History',
      settings: 'Settings',
    },
    hero: {
      title: 'Save Video & Audio to Your Device',
      subtitle:
        'Paste a link from TikTok, Instagram, Facebook, YouTube, or a direct media file to inspect real qualities and download MP4 or MP3.',
    },
    footer: {
      left: 'AYUSH VD · Authorized & Public Media Downloader',
      right: 'Saves directly to device Downloads',
    },
    pwa: {
      install: 'Install',
      installApp: 'Install App',
      installPwa: 'Install PWA',
      pasteLink: 'Paste Link',
      guideTitle: 'Install AYUSH VD on Your Phone',
      guideSubtitle: 'Add to your home screen for full-screen standalone access',
      iosStep1: 'Tap the Share button in Safari.',
      iosStep2: 'Scroll down and select "Add to Home Screen".',
      androidStep1: "Open Chrome's menu (three dots at the top right).",
      androidStep2: 'Tap "Add to Home screen" or "Install app".',
      androidStep3: 'Launch AYUSH VD directly from your Android app drawer.',
      gotIt: 'Got it',
      closeLabel: 'Close install instructions',
      offlineMessage:
        'Offline mode — Saved download history remains available, but fetching new links requires internet.',
    },
    downloader: {
      supportedPlatforms: 'Supported Platforms',
      autoDetected: 'Auto-detected',
      selectedPrefix: 'Selected',
      selectOrPaste: 'Select or paste a link',
      selectedBadge: 'SELECTED',
      mediaUrlLabel: 'Media URL',
      urlPlaceholder: 'Paste TikTok, Instagram, Facebook, YouTube, or MP4 link',
      clearUrl: 'Clear URL',
      paste: 'Paste',
      checkMedia: 'Check Media',
      checkingLink: 'Checking Link...',
      openCookiesSettings: 'Open Cookies & Proxy Settings',
      outputFormat: 'Output Format',
      mp4Video: 'MP4 VIDEO',
      mp3Audio: 'MP3 AUDIO',
      videoQuality: 'Video Quality',
      audioBitrate: 'Audio Bitrate',
      verifiedFromSource: 'Verified from source',
      inspectForSizes: 'Inspect link for exact sizes',
      unavailable: 'Unavailable',
      ready: 'Ready',
      downloadInProgress: 'Download in Progress...',
      downloadButton: 'Download',
      convertingMerging: 'Converting / Merging',
      savedToDownloads: 'Saved to Downloads',
      cancel: 'Cancel',
      retryDownload: 'Retry Download',
      saveFileAgain: 'Save File Again',
      addCookiesInSettings: 'Add Cookies / Proxy in Settings',
      clipboardEmpty: 'Clipboard is empty. Paste a link manually into the box.',
      clipboardBlocked: 'Clipboard permission blocked by browser. Long-press the box to paste.',
      enterValidFirst: 'Please paste a valid video or audio link first.',
      enterValidBeforeDownload: 'Enter a valid media URL before downloading.',
      videoQualUnavailable: 'Selected video resolution is unavailable for this source.',
      audioQualUnavailable: 'Selected audio bitrate is unavailable for this source.',
      unableToInspect: 'Unable to inspect this link.',
      networkInspectError:
        'Network error while reaching the server. Check your connection and try again.',
      couldNotStart: 'Could not start download.',
      networkStartError: 'Network error starting download. Please try again.',
      upToLabel: 'Up to',
      audioLabel: 'Audio',
      directMediaFile: 'Direct Media File',
      webMediaLink: 'Web Media Link',
      morePlatformsNote: 'Also auto-detects: X (Twitter), Reddit, Vimeo & direct MP4/MP3 links',
      multiEngineStatusButton: 'Multi-Engine Status',
      enginePanelTitle: 'Multi-Engine System',
      engineStatusLabel: 'Engine Status',
      currentEngineLabel: 'Current Engine',
      fallbackStatusLabel: 'Auto Fallback',
      engineOnline: 'Online',
      fallbackReady: 'Active (Standby)',
      fallbackOff: 'Disabled',
      fallbackTriggered: 'Fallback Used',
      autoStandby: 'Auto-Select',
      retryAttemptLabel: 'Retry',
      noVideoStreams: 'No video streams available for this source. Switch to MP3 Audio.',
      noAudioStreams: 'No audio track available for this source.',
    },
    history: {
      title: 'Download History',
      subtitle: 'Completed and attempted media downloads saved on this device.',
      clearAll: 'Clear All',
      confirmClear: 'Confirm Clear',
      cancel: 'Cancel',
      emptyTitle: 'No downloads yet',
      emptyBody:
        'Paste a TikTok, Instagram, Facebook, YouTube, or direct media link in the Downloader tab to save your first file.',
      saveFile: 'Save File',
      openLink: 'Open Link',
      share: 'Share',
      remove: 'Remove',
      copiedLink: 'Copied link for',
      statusCompleted: 'Completed',
      statusFailed: 'Failed',
      statusCanceled: 'Canceled',
    },
    settings: {
      title: 'Settings',
      subtitle: 'Configure language, appearance, default download quality, and app details.',
      languageSectionTitle: 'App Language',
      languageSectionDesc: 'Switch interface language between English and Sinhala.',
      englishLabel: 'English',
      sinhalaLabel: 'සිංහල (Sinhala)',
      appearanceTitle: 'Appearance & Defaults',
      appearanceDesc: 'Preferences apply immediately on your device.',
      darkThemeSurface: 'Dark Theme Surface',
      darkNavy: 'Dark Navy',
      obsidianBlack: 'Obsidian Black',
      defaultFormat: 'Default Format',
      defaultVideoQuality: 'Default Video Quality',
      defaultAudioBitrate: 'Default Audio Bitrate',
      verificationTitle: 'Platform Verification (Cookies & Proxy)',
      verificationDesc:
        'Optional. If YouTube or Instagram flags the cloud server IP with a sign-in or bot check, paste your Netscape cookies.txt or a proxy URL below. Credentials stay in your browser and are deleted from server memory immediately after each job.',
      cookiesLabel: 'Netscape cookies.txt',
      importTxt: 'Import .txt file',
      clearCookies: 'Clear saved cookies',
      proxyLabel: 'Optional HTTP / SOCKS5 Proxy URL',
      storageTitle: 'Download Location & Storage',
      storageDesc:
        "Downloaded MP4 videos and MP3 audio tracks are saved by Chrome directly into your Android phone's Downloads folder and indexed in Google Files automatically.",
      downloadHistoryLabel: 'Download History',
      savedEntries: 'saved entries',
      clearHistory: 'Clear History',
      confirm: 'Confirm',
      cancel: 'Cancel',
      aboutButtonTitle: 'About App',
      aboutButtonSubtitle: 'Developer info, version & company message',
      aboutDialogTitle: 'About AYUSH VD',
      aboutCompanyMessageLine1:
        'This app was developed by AP AYUSH Pvt (Ltd) Company to enhance your social media enjoyment.',
      aboutCompanyMessageLine2: 'Stay connected with us for more upcoming features.',
      aboutCompanyMessageLine3: 'Thank you!',
      aboutAppNameLabel: 'App Name',
      aboutVersionLabel: 'Version',
      aboutDeveloperLabel: 'Developed By',
      close: 'Close',
      cookiesSizeError: 'Cookies file must be under 512 KB.',
      cookiesLoadedNotice: 'Loaded cookies.txt into local browser storage.',
      cookiesClearedNotice: 'Cleared saved cookies.',
      historyClearedNotice: 'Download history cleared.',
      engineSectionTitle: 'Multi-Engine & API Configuration',
      engineSectionDesc:
        'Manage automatic engine selection, fallback behavior, and view server-configured extractor APIs.',
      autoFallbackLabel: 'Automatic Fallback',
      autoFallbackHint: 'Try compatible secondary engines if primary fails',
      enabledLabel: 'Enabled',
      disabledLabel: 'Disabled',
      engineModeLabel: 'Engine Selection Mode',
      engineModeAuto: 'Auto (Multi-Engine)',
      engineModePrimary: 'Primary Engine Only',
      serverEnginesLabel: 'Server Engines Status',
      apiServerNote:
        'Third-party API keys stay strictly on the server via SECONDARY_MEDIA_API_URL and SECONDARY_MEDIA_API_KEY environment variables.',
      resetSettingsTitle: 'Reset All Settings',
      resetSettingsDesc:
        'Restore language, theme, default format, quality presets, engine mode, cookies, and proxy back to their original defaults.',
      resetSettingsButton: 'Reset to Default Settings',
      settingsResetNotice: 'All app settings restored to initial defaults.',
      refreshEngines: 'Refresh Status',
      refreshingEngines: 'Checking...',
      enginesRefreshedNotice: 'Engine status refreshed from server.',
      soundEffectsLabel: 'Touch Click Sounds',
      soundOnLabel: 'Sound On',
      soundOffLabel: 'Muted',
    },
  },
  si: {
    nav: {
      downloader: 'Download',
      history: 'ඉතිහාසය',
      settings: 'සැකසුම්',
    },
    hero: {
      title: 'වීඩියො හා සිංදු බාගත කරගන්න',
      subtitle:
        'Paste a link from TikTok, Instagram, Facebook, YouTube, or a direct media file to inspect real qualities and download MP4 or MP3.',
    },
    footer: {
      left: 'AYUSH VD · Authorized & Public Media Downloader',
      right: 'Saves directly to device Downloads',
    },
    pwa: {
      install: 'Install',
      installApp: 'Install App',
      installPwa: 'Install PWA',
      pasteLink: 'Paste Link',
      guideTitle: 'Phone එකට AYUSH VD Install කරගන්න',
      guideSubtitle: 'Add to your home screen for full-screen standalone access',
      iosStep1: 'Tap the Share button in Safari.',
      iosStep2: 'Scroll down and select "Add to Home Screen".',
      androidStep1: "Open Chrome's menu (three dots at the top right).",
      androidStep2: 'Tap "Add to Home screen" or "Install app".',
      androidStep3: 'Launch AYUSH VD directly from your Android app drawer.',
      gotIt: 'හරි',
      closeLabel: 'Close',
      offlineMessage:
        'Offline mode — Saved download history remains available, but fetching new links requires internet.',
    },
    downloader: {
      supportedPlatforms: 'Platforms තෝරන්න',
      autoDetected: 'Auto-detected',
      selectedPrefix: 'Selected',
      selectOrPaste: 'Select or paste a link',
      selectedBadge: 'SELECTED',
      mediaUrlLabel: 'Video / Audio Link එක',
      urlPlaceholder: 'Paste TikTok, Instagram, Facebook, YouTube, or MP4 link',
      clearUrl: 'Clear URL',
      paste: 'Paste',
      checkMedia: 'Link එක Check කරන්න',
      checkingLink: 'Check කරමින්...',
      openCookiesSettings: 'Open Cookies & Proxy Settings',
      outputFormat: 'Format එක',
      mp4Video: 'MP4 Video',
      mp3Audio: 'MP3 Audio',
      videoQuality: 'Video Quality එක',
      audioBitrate: 'Audio Quality එක',
      verifiedFromSource: 'Verified from source',
      inspectForSizes: 'Inspect link for exact sizes',
      unavailable: 'Unavailable',
      ready: 'Ready',
      downloadInProgress: 'Download වෙමින් පවතී...',
      downloadButton: 'Download කරන්න',
      convertingMerging: 'Converting / Merging',
      savedToDownloads: 'Saved to Downloads',
      cancel: 'Cancel',
      retryDownload: 'නැවත Try කරන්න',
      saveFileAgain: 'ආයෙත් Save කරන්න',
      addCookiesInSettings: 'Add Cookies / Proxy in Settings',
      clipboardEmpty: 'Clipboard is empty. Paste a link manually into the box.',
      clipboardBlocked: 'Clipboard permission blocked by browser. Long-press the box to paste.',
      enterValidFirst: 'Please paste a valid video or audio link first.',
      enterValidBeforeDownload: 'Enter a valid media URL before downloading.',
      videoQualUnavailable: 'Selected video resolution is unavailable for this source.',
      audioQualUnavailable: 'Selected audio bitrate is unavailable for this source.',
      unableToInspect: 'Unable to inspect this link.',
      networkInspectError:
        'Network error while reaching the server. Check your connection and try again.',
      couldNotStart: 'Could not start download.',
      networkStartError: 'Network error starting download. Please try again.',
      upToLabel: 'Up to',
      audioLabel: 'Audio',
      directMediaFile: 'Direct Media File',
      webMediaLink: 'Web Media Link',
      morePlatformsNote: 'Also auto-detects: X (Twitter), Reddit, Vimeo & direct MP4/MP3 links',
      multiEngineStatusButton: 'Multi-Engine Status',
      enginePanelTitle: 'Multi-Engine තත්ත්වය',
      engineStatusLabel: 'Engine Status',
      currentEngineLabel: 'Current Engine',
      fallbackStatusLabel: 'Auto Fallback',
      engineOnline: 'Online',
      fallbackReady: 'Active (Standby)',
      fallbackOff: 'Disabled',
      fallbackTriggered: 'Fallback Used',
      autoStandby: 'Auto-Select',
      retryAttemptLabel: 'Retry',
      noVideoStreams: 'No video streams available for this source. Switch to MP3 Audio.',
      noAudioStreams: 'No audio track available for this source.',
    },
    history: {
      title: 'Download ඉතිහාසය',
      subtitle: 'Completed and attempted media downloads saved on this device.',
      clearAll: 'ඔක්කොම මකන්න',
      confirmClear: 'Confirm',
      cancel: 'Cancel',
      emptyTitle: 'තවම Downloads නැහැ',
      emptyBody:
        'Paste a TikTok, Instagram, Facebook, YouTube, or direct media link in the Downloader tab to save your first file.',
      saveFile: 'Save කරන්න',
      openLink: 'Link එක බලන්න',
      share: 'Share',
      remove: 'මකන්න',
      copiedLink: 'Copied link for',
      statusCompleted: 'Completed',
      statusFailed: 'Failed',
      statusCanceled: 'Canceled',
    },
    settings: {
      title: 'සැකසුම්',
      subtitle: 'Configure language, appearance, default download quality, and app details.',
      languageSectionTitle: 'App භාෂාව (Language)',
      languageSectionDesc: 'Switch main interface language between English and සිංහල.',
      englishLabel: 'English',
      sinhalaLabel: 'සිංහල',
      appearanceTitle: 'Theme සහ Defaults',
      appearanceDesc: 'Preferences apply immediately on your device.',
      darkThemeSurface: 'Dark Theme Surface',
      darkNavy: 'Dark Navy',
      obsidianBlack: 'Obsidian Black',
      defaultFormat: 'Default Format',
      defaultVideoQuality: 'Default Video Quality',
      defaultAudioBitrate: 'Default Audio Bitrate',
      verificationTitle: 'Cookies සහ Proxy සැකසුම්',
      verificationDesc:
        'Optional. If YouTube or Instagram flags the cloud server IP with a sign-in or bot check, paste your Netscape cookies.txt or a proxy URL below. Credentials stay in your browser and are deleted from server memory immediately after each job.',
      cookiesLabel: 'Netscape cookies.txt',
      importTxt: 'Import .txt file',
      clearCookies: 'Clear saved cookies',
      proxyLabel: 'Optional HTTP / SOCKS5 Proxy URL',
      storageTitle: 'Storage සහ Download Location',
      storageDesc:
        "Downloaded MP4 videos and MP3 audio tracks are saved by Chrome directly into your Android phone's Downloads folder and indexed in Google Files automatically.",
      downloadHistoryLabel: 'Download History',
      savedEntries: 'saved entries',
      clearHistory: 'ඉතිහාසය මකන්න',
      confirm: 'Confirm',
      cancel: 'Cancel',
      aboutButtonTitle: 'App එක ගැන',
      aboutButtonSubtitle: 'Developer info, version & company message',
      aboutDialogTitle: 'AYUSH VD ගැන',
      aboutCompanyMessageLine1:
        'ඔබේ Social Media විනෝදාස්වාදය වැඩි කරන්න AP AYUSH Pvt (Ltd) සමාගම විසින් මෙම App එක නිර්මාණය කර ඇත.',
      aboutCompanyMessageLine2: 'තවත් අලුත් Features සඳහා අපිත් එක්ක දිගටම ඉන්න.',
      aboutCompanyMessageLine3: 'ස්තූතියි!',
      aboutAppNameLabel: 'App Name',
      aboutVersionLabel: 'Version',
      aboutDeveloperLabel: 'Developed By',
      close: 'වසන්න',
      cookiesSizeError: 'Cookies file must be under 512 KB.',
      cookiesLoadedNotice: 'Loaded cookies.txt into local browser storage.',
      cookiesClearedNotice: 'Cleared saved cookies.',
      historyClearedNotice: 'Download history cleared.',
      engineSectionTitle: 'Multi-Engine සහ Fallback',
      engineSectionDesc:
        'Manage automatic engine selection, fallback behavior, and view server-configured extractor APIs.',
      autoFallbackLabel: 'Automatic Fallback',
      autoFallbackHint: 'Try compatible secondary engines if primary fails',
      enabledLabel: 'Enabled',
      disabledLabel: 'Disabled',
      engineModeLabel: 'Engine Selection Mode',
      engineModeAuto: 'Auto (Multi-Engine)',
      engineModePrimary: 'Primary Engine Only',
      serverEnginesLabel: 'Server Engines Status',
      apiServerNote:
        'Third-party API keys stay strictly on the server via SECONDARY_MEDIA_API_URL and SECONDARY_MEDIA_API_KEY environment variables.',
      resetSettingsTitle: 'Settings මුල් තත්ත්වයට ගන්න',
      resetSettingsDesc:
        'Restore language, theme, default format, quality presets, engine mode, cookies, and proxy back to their original defaults.',
      resetSettingsButton: 'මුල් Settings වලට Reset කරන්න',
      settingsResetNotice: 'All app settings restored to initial defaults.',
      refreshEngines: 'Status පරීක්ෂා කරන්න',
      refreshingEngines: 'Checking...',
      enginesRefreshedNotice: 'Engine status refreshed from server.',
      soundEffectsLabel: 'Button Touch Sounds',
      soundOnLabel: 'Sound On',
      soundOffLabel: 'Muted',
    },
  },
};
