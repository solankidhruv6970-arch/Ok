package com.zoya.virtualcompanion;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.text.TextUtils;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(
    name = "ZoyaAgent",
    permissions = {
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS }),
        @Permission(alias = "phone", strings = { Manifest.permission.CALL_PHONE })
    }
)
public class ZoyaAgentPlugin extends Plugin {

    private static class ContactCandidate {
        final String displayName;
        final String phoneNumber;
        final int score;

        ContactCandidate(String displayName, String phoneNumber, int score) {
            this.displayName = displayName;
            this.phoneNumber = phoneNumber;
            this.score = score;
        }
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        boolean micGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;

        boolean cameraGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED;

        boolean contactsGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED;

        boolean callPhoneGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED;

        boolean accessibilityEnabled = ZoyaAccessibilityService.isServiceEnabled(ctx);
        boolean screenCaptureActive = ZoyaScreenCaptureService.isActive();

        boolean exactAlarmsAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarmsAllowed = am != null && am.canScheduleExactAlarms();
        }

        boolean batteryIgnored = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryIgnored = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject res = new JSObject();
        res.put("isNative", true);
        res.put("micGranted", micGranted);
        res.put("cameraGranted", cameraGranted);
        res.put("contactsGranted", contactsGranted);
        res.put("callPhoneGranted", callPhoneGranted);
        res.put("accessibilityEnabled", accessibilityEnabled);
        res.put("screenCaptureActive", screenCaptureActive);
        res.put("exactAlarmsAllowed", exactAlarmsAllowed);
        res.put("batteryOptimizationIgnored", batteryIgnored);
        call.resolve(res);
    }

    @PluginMethod
    public void setVoiceAudioMode(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        Context ctx = getContext();
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        if (am == null) {
            resolveActionError(call, "AudioManager unavailable");
            return;
        }

        try {
            if (active) {
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                boolean hasExternalHeadset = hasExternalAudioRoute(am);
                if (!hasExternalHeadset) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                            if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                am.setCommunicationDevice(dev);
                                break;
                            }
                        }
                    } else {
                        am.setSpeakerphoneOn(true);
                    }
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
            }
            resolveActionResult(call, true, null);
        } catch (Exception e) {
            resolveActionError(call, e.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private boolean hasExternalAudioRoute(AudioManager am) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo dev : outputs) {
                int type = dev.getType();
                if (
                    type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                    type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                    type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                    type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                    type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET)
                ) {
                    return true;
                }
            }
            return false;
        }
        return am.isWiredHeadsetOn() || am.isBluetoothA2dpOn() || am.isBluetoothScoOn();
    }

    @PluginMethod
    public void requestCallPermissions(PluginCall call) {
        boolean hasContacts = getPermissionState("contacts") == PermissionState.GRANTED;
        boolean hasPhone = getPermissionState("phone") == PermissionState.GRANTED;
        if (hasContacts && hasPhone) {
            JSObject res = new JSObject();
            res.put("contactsGranted", true);
            res.put("callPhoneGranted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAliases(
            new String[] { "contacts", "phone" },
            call,
            "handleCallPermissionsResult"
        );
    }

    @PermissionCallback
    private void handleCallPermissionsResult(PluginCall call) {
        if (call == null) return;
        JSObject res = new JSObject();
        res.put("contactsGranted", getPermissionState("contacts") == PermissionState.GRANTED);
        res.put("callPhoneGranted", getPermissionState("phone") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void callContact(PluginCall call) {
        String query = call.getString("query", "").trim();
        if (query.isEmpty()) {
            resolveActionError(call, "कॉल करने के लिए नाम या नंबर बताएँ।");
            return;
        }

        String directDigits = extractDialableNumber(query);
        if (directDigits != null) {
            if (getPermissionState("phone") != PermissionState.GRANTED) {
                requestPermissionForAlias("phone", call, "handleDirectNumberPhonePermResult");
                return;
            }
            placeCallIntent(call, query, directDigits);
            return;
        }

        boolean hasContacts = getPermissionState("contacts") == PermissionState.GRANTED;
        boolean hasPhone = getPermissionState("phone") == PermissionState.GRANTED;
        if (!hasContacts || !hasPhone) {
            requestPermissionForAliases(
                new String[] { "contacts", "phone" },
                call,
                "handleCallContactPermissionResult"
            );
            return;
        }

        performContactLookupAndCall(call);
    }

    @PermissionCallback
    private void handleDirectNumberPhonePermResult(PluginCall call) {
        if (call == null) return;
        String query = call.getString("query", "").trim();
        String directDigits = extractDialableNumber(query);
        if (directDigits == null) {
            resolveActionError(call, "फ़ोन नंबर सही नहीं है।");
            return;
        }
        placeCallIntent(call, query, directDigits);
    }

    @PermissionCallback
    private void handleCallContactPermissionResult(PluginCall call) {
        if (call == null) return;
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("permissionDenied", true);
            res.put("error", "कॉन्टैक्ट पढ़ने की अनुमति नहीं मिली। कृपया Permissions में 'कॉल और कॉन्टैक्ट्स' ऑन करें।");
            call.resolve(res);
            return;
        }
        performContactLookupAndCall(call);
    }

    private void performContactLookupAndCall(PluginCall call) {
        String query = call.getString("query", "").trim();
        JSArray variantsArr = call.getArray("variants");
        List<String> searchTerms = buildExpandedSearchTerms(query, variantsArr);

        List<ContactCandidate> candidates = searchPhoneContacts(getContext(), searchTerms);
        if (candidates.isEmpty()) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("notFound", true);
            res.put("error", "फ़ोन की कॉन्टैक्ट लिस्ट में '" + query + "' नाम का कोई नंबर नहीं मिला।");
            call.resolve(res);
            return;
        }

        ContactCandidate best = candidates.get(0);
        // Check if multiple distinct contacts tied at the exact top score (e.g. "Rahul Sharma" & "Rahul Verma")
        List<String> tiedNames = new ArrayList<>();
        tiedNames.add(best.displayName);
        for (int i = 1; i < candidates.size(); i++) {
            ContactCandidate c = candidates.get(i);
            if (c.score == best.score && !c.displayName.equalsIgnoreCase(best.displayName)) {
                if (!tiedNames.contains(c.displayName)) {
                    tiedNames.add(c.displayName);
                }
            }
        }

        if (tiedNames.size() > 1 && best.score < 95) {
            JSArray matches = new JSArray();
            for (int i = 0; i < Math.min(3, tiedNames.size()); i++) {
                matches.put(tiedNames.get(i));
            }
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("ambiguous", true);
            res.put("matches", matches);
            res.put(
                "error",
                "फ़ोन में एक से ज़्यादा मिलते-जुलते नाम हैं: " + TextUtils.join(", ", tiedNames.subList(0, Math.min(3, tiedNames.size())))
            );
            call.resolve(res);
            return;
        }

        placeCallIntent(call, best.displayName, best.phoneNumber);
    }

    private void placeCallIntent(PluginCall call, String contactName, String phoneNumber) {
        Context ctx = getContext();
        String sanitized = phoneNumber.replaceAll("[^\\d+*#]", "");
        if (sanitized.isEmpty()) {
            resolveActionError(call, "कॉन्टैक्ट का फ़ोन नंबर अमान्य है।");
            return;
        }

        boolean hasCallPermission = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED;

        try {
            Intent intent = new Intent(
                hasCallPermission ? Intent.ACTION_CALL : Intent.ACTION_DIAL,
                Uri.parse("tel:" + Uri.encode(sanitized))
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", hasCallPermission ? "call" : "dial");
            res.put("contactName", contactName);
            res.put("phoneNumber", phoneNumber);
            call.resolve(res);
        } catch (Exception e) {
            resolveActionError(call, "कॉल शुरू नहीं हो सकी: " + e.getMessage());
        }
    }

    private String extractDialableNumber(String input) {
        if (input == null) return null;
        String trimmed = input.trim();
        if (trimmed.matches("^[+\\d][\\d\\s\\-()]{5,}$")) {
            String digits = trimmed.replaceAll("[^\\d+]", "");
            if (digits.replace("+", "").length() >= 6) {
                return digits;
            }
        }
        return null;
    }

    private List<String> buildExpandedSearchTerms(String query, JSArray variantsArr) {
        Set<String> terms = new LinkedHashSet<>();
        addTermWithTransliteration(terms, query);

        if (variantsArr != null) {
            for (int i = 0; i < variantsArr.length(); i++) {
                try {
                    String v = variantsArr.getString(i);
                    addTermWithTransliteration(terms, v);
                } catch (Exception ignored) {
                }
            }
        }

        Map<String, String[]> familyAliases = new HashMap<>();
        String[] papaAliases = { "papa", "papaji", "papa ji", "dad", "daddy", "father", "pita", "pitaji", "babuji", "appa", "abba" };
        String[] momAliases = { "mummy", "mammi", "mom", "mother", "maa", "mataji", "mata ji", "ammi", "amma", "mamma" };
        String[] bhaiAliases = { "bhaiya", "bhai", "brother", "bro", "bhaiya ji" };
        String[] didiAliases = { "didi", "di", "sister", "sis", "bahan" };
        String[] dadaAliases = { "dada", "dadaji", "grandfather", "grandpa" };
        String[] dadiAliases = { "dadi", "dadiji", "grandmother", "grandma" };
        String[] chachaAliases = { "chacha", "chachaji", "uncle" };
        String[] mamaAliases = { "mama", "mamaji", "uncle" };
        String[] jijaAliases = { "jija", "jijaji" };

        for (String k : new String[] { "पापा", "पापाजी", "पापा जी", "पिताजी", "पिता", "डैड", "बाबूजी", "papa", "dad", "father", "daddy", "pitaji" }) {
            familyAliases.put(k, papaAliases);
        }
        for (String k : new String[] { "मम्मी", "माँ", "मां", "मम्मा", "माताजी", "मॉम", "अम्मी", "mummy", "mom", "mother", "maa", "ammi" }) {
            familyAliases.put(k, momAliases);
        }
        for (String k : new String[] { "भैया", "भाई", "भईया", "bhaiya", "bhai", "brother" }) {
            familyAliases.put(k, bhaiAliases);
        }
        for (String k : new String[] { "दीदी", "बहन", "didi", "sister" }) {
            familyAliases.put(k, didiAliases);
        }
        for (String k : new String[] { "दादा", "दादाजी", "dada", "dadaji" }) {
            familyAliases.put(k, dadaAliases);
        }
        for (String k : new String[] { "दादी", "दादीजी", "dadi", "dadiji" }) {
            familyAliases.put(k, dadiAliases);
        }
        for (String k : new String[] { "चाचा", "चाचाजी", "chacha", "chachaji" }) {
            familyAliases.put(k, chachaAliases);
        }
        for (String k : new String[] { "मामा", "मामाजी", "mama", "mamaji" }) {
            familyAliases.put(k, mamaAliases);
        }
        for (String k : new String[] { "जीजा", "जीजाजी", "jija", "jijaji" }) {
            familyAliases.put(k, jijaAliases);
        }

        List<String> currentSnapshot = new ArrayList<>(terms);
        for (String term : currentSnapshot) {
            String[] extra = familyAliases.get(term);
            if (extra != null) {
                for (String alias : extra) {
                    terms.add(alias);
                }
            }
        }

        return new ArrayList<>(terms);
    }

    private void addTermWithTransliteration(Set<String> terms, String raw) {
        if (raw == null) return;
        String clean = raw.trim().toLowerCase(Locale.ROOT)
            .replaceAll("\\s+(?:ji|को|ko|sir|bhai)$", "")
            .trim();
        if (clean.isEmpty()) return;
        terms.add(clean);
        String latin = transliterateDevanagariToLatin(clean);
        if (!latin.isEmpty() && !latin.equals(clean)) {
            terms.add(latin);
        }
    }

    private String transliterateDevanagariToLatin(String input) {
        if (input == null || input.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        int len = input.length();
        for (int i = 0; i < len; i++) {
            char c = input.charAt(i);
            char next = (i + 1 < len) ? input.charAt(i + 1) : 0;
            boolean nextIsMatraOrHalant = (next >= '\u093E' && next <= '\u094D') || next == '\u0902' || next == '\u0901';

            String mapped = mapDevanagariChar(c);
            if (mapped != null) {
                sb.append(mapped);
                if (isDevanagariConsonant(c) && !nextIsMatraOrHalant && i + 1 < len && isDevanagariChar(next)) {
                    sb.append('a');
                }
            } else {
                sb.append(c);
            }
        }
        return sb.toString().replaceAll("\\s+", " ").trim();
    }

    private boolean isDevanagariChar(char c) {
        return c >= '\u0900' && c <= '\u097F';
    }

    private boolean isDevanagariConsonant(char c) {
        return (c >= '\u0915' && c <= '\u0939') || (c >= '\u0958' && c <= '\u095F');
    }

    private String mapDevanagariChar(char c) {
        switch (c) {
            case 'अ': return "a";
            case 'आ': case 'ा': return "a";
            case 'इ': case 'ि': return "i";
            case 'ई': case 'ी': return "ee";
            case 'उ': case 'ु': return "u";
            case 'ऊ': case 'ू': return "oo";
            case 'ए': case 'े': return "e";
            case 'ऐ': case 'ै': return "ai";
            case 'ओ': case 'ो': return "o";
            case 'औ': case 'ौ': return "au";
            case 'ं': case 'ँ': return "n";
            case '्': return "";
            case 'क': return "k";
            case 'ख': return "kh";
            case 'ग': return "g";
            case 'घ': return "gh";
            case 'च': return "ch";
            case 'छ': return "chh";
            case 'ज': return "j";
            case 'झ': return "jh";
            case 'ट': case 'त': return "t";
            case 'ठ': case 'थ': return "th";
            case 'ड': case 'द': return "d";
            case 'ढ': case 'ध': return "dh";
            case 'ण': case 'न': return "n";
            case 'प': return "p";
            case 'फ': return "ph";
            case 'ब': return "b";
            case 'भ': return "bh";
            case 'म': return "m";
            case 'य': return "y";
            case 'र': return "r";
            case 'ल': return "l";
            case 'व': return "v";
            case 'श': case 'ष': return "sh";
            case 'स': return "s";
            case 'ह': return "h";
            case 'क़': return "q";
            case 'ख़': return "kh";
            case 'ग़': return "g";
            case 'ज़': return "z";
            case 'फ़': return "f";
            case 'ड़': return "r";
            case 'ढ़': return "rh";
            default: return null;
        }
    }

    private String phoneticFold(String text) {
        return text.toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9\\u0900-\\u097F\\s]", " ")
            .replaceAll("ee", "i")
            .replaceAll("oo", "u")
            .replaceAll("aa", "a")
            .replaceAll("w", "v")
            .replaceAll("ph", "f")
            .replaceAll("\\s+", " ")
            .trim();
    }

    private List<ContactCandidate> searchPhoneContacts(Context ctx, List<String> searchTerms) {
        List<ContactCandidate> matched = new ArrayList<>();
        Map<String, ContactCandidate> bestByName = new LinkedHashMap<>();

        ContentResolver resolver = ctx.getContentResolver();
        String[] projection = {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        };

        try (
            Cursor cursor = resolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            )
        ) {
            if (cursor == null) return matched;

            int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
            int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
            if (nameIdx < 0 || numIdx < 0) return matched;

            while (cursor.moveToNext()) {
                String rawName = cursor.getString(nameIdx);
                String rawNumber = cursor.getString(numIdx);
                if (TextUtils.isEmpty(rawName) || TextUtils.isEmpty(rawNumber)) continue;

                String cleanName = rawName.trim();
                String lowerName = cleanName.toLowerCase(Locale.ROOT);
                String foldedName = phoneticFold(cleanName);
                String[] nameWords = lowerName.split("\\s+");

                int bestScore = 0;
                for (String term : searchTerms) {
                    if (term.isEmpty()) continue;
                    String foldedTerm = phoneticFold(term);

                    if (lowerName.equals(term) || (!foldedTerm.isEmpty() && foldedName.equals(foldedTerm))) {
                        bestScore = Math.max(bestScore, 100);
                    } else {
                        for (String w : nameWords) {
                            if (w.equals(term) || phoneticFold(w).equals(foldedTerm)) {
                                bestScore = Math.max(bestScore, 90);
                            }
                        }
                        if (lowerName.startsWith(term)) {
                            bestScore = Math.max(bestScore, 85);
                        } else if (lowerName.contains(term) || (!foldedTerm.isEmpty() && foldedName.contains(foldedTerm))) {
                            bestScore = Math.max(bestScore, 70);
                        }
                    }
                }

                if (bestScore > 0) {
                    String dedupKey = lowerName;
                    ContactCandidate existing = bestByName.get(dedupKey);
                    if (existing == null || bestScore > existing.score) {
                        bestByName.put(dedupKey, new ContactCandidate(cleanName, rawNumber.trim(), bestScore));
                    }
                }
            }
        } catch (Exception ignored) {
        }

        matched.addAll(bestByName.values());
        matched.sort((a, b) -> Integer.compare(b.score, a.score));
        return matched;
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void requestScreenCapture(PluginCall call) {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getContext()
                .getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mpm == null) {
                JSObject res = new JSObject();
                res.put("granted", false);
                call.resolve(res);
                return;
            }
            Intent captureIntent = mpm.createScreenCaptureIntent();
            startActivityForResult(call, captureIntent, "handleScreenCaptureResult");
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("granted", false);
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void handleScreenCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        JSObject res = new JSObject();
        if (result != null && result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            Intent svcIntent = new Intent(getContext(), ZoyaScreenCaptureService.class);
            svcIntent.setAction(ZoyaScreenCaptureService.ACTION_START);
            svcIntent.putExtra(ZoyaScreenCaptureService.EXTRA_RESULT_CODE, result.getResultCode());
            svcIntent.putExtra(ZoyaScreenCaptureService.EXTRA_DATA, result.getData());
            ContextCompat.startForegroundService(getContext(), svcIntent);
            res.put("granted", true);
        } else {
            res.put("granted", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void stopScreenCapture(PluginCall call) {
        try {
            Intent svcIntent = new Intent(getContext(), ZoyaScreenCaptureService.class);
            svcIntent.setAction(ZoyaScreenCaptureService.ACTION_STOP);
            getContext().startService(svcIntent);
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("stopped", true);
        call.resolve(res);
    }

    @PluginMethod
    public void captureScreenFrame(PluginCall call) {
        ZoyaScreenCaptureService.ScreenFrame frame = ZoyaScreenCaptureService.grabLatestFrame();
        JSObject res = new JSObject();
        if (frame != null && frame.base64 != null) {
            res.put("base64", frame.base64);
            res.put("mimeType", "image/jpeg");
            res.put("width", frame.width);
            res.put("height", frame.height);
        } else {
            res.put("error", "स्क्रीन फ्रेम उपलब्ध नहीं है।");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void tap(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        float x = call.getDouble("x", 0.0).floatValue();
        float y = call.getDouble("y", 0.0).floatValue();
        svc.performTap(x, y, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void swipe(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        float x1 = call.getDouble("x1", 0.0).floatValue();
        float y1 = call.getDouble("y1", 0.0).floatValue();
        float x2 = call.getDouble("x2", 0.0).floatValue();
        float y2 = call.getDouble("y2", 0.0).floatValue();
        long durationMs = call.getInt("durationMs", 300);
        svc.performSwipe(x1, y1, x2, y2, durationMs, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void scroll(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String direction = call.getString("direction", "down");
        svc.performScroll(direction, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void typeText(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String text = call.getString("text", "");
        boolean ok = svc.performTypeText(text);
        resolveActionResult(call, ok, ok ? null : "टाइप करने के लिए कोई सक्रिय बॉक्स नहीं मिला।");
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        String name = call.getString("name", "");
        String launchedPkg = ZoyaAccessibilityService.openInstalledApp(getContext(), name);
        JSObject res = new JSObject();
        if (launchedPkg != null) {
            res.put("ok", true);
            res.put("packageName", launchedPkg);
        } else {
            res.put("ok", false);
            res.put("error", name + " ऐप फोन में नहीं मिला।");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void globalAction(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String action = call.getString("action", "back");
        boolean ok = svc.performNavigationAction(action);
        resolveActionResult(call, ok, ok ? null : "नेविगेशन एक्शन नहीं चल पाया।");
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getContext().getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                JSObject res = new JSObject();
                res.put("opened", true);
                call.resolve(res);
            } catch (Exception inner) {
                JSObject res = new JSObject();
                res.put("opened", false);
                call.resolve(res);
            }
        }
    }

    @PluginMethod
    public void scheduleAutomation(PluginCall call) {
        Context ctx = getContext();
        String id = call.getString("id", String.valueOf(System.currentTimeMillis()));
        String title = call.getString("title", "ज़ोया ऑटोमेशन");
        String message = call.getString("message", "");
        String targetApp = call.getString("targetApp", "WhatsApp");
        String phoneOrTarget = call.getString("phoneOrTarget", "");
        long triggerAtMillis = call.getDouble("triggerAtMillis", (double) System.currentTimeMillis()).longValue();

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            resolveActionError(call, "AlarmManager उपलब्ध नहीं है।");
            return;
        }

        Intent intent = new Intent(ctx, ZoyaAutomationReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("title", title);
        intent.putExtra("message", message);
        intent.putExtra("targetApp", targetApp);
        intent.putExtra("phoneOrTarget", phoneOrTarget);

        PendingIntent pi = PendingIntent.getBroadcast(
            ctx,
            Math.abs(id.hashCode()),
            intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
            resolveActionResult(call, true, null);
        } catch (Exception e) {
            resolveActionError(call, e.getMessage());
        }
    }

    @PluginMethod
    public void cancelAutomation(PluginCall call) {
        Context ctx = getContext();
        String id = call.getString("id", "");
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null && !id.isEmpty()) {
            Intent intent = new Intent(ctx, ZoyaAutomationReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                Math.abs(id.hashCode()),
                intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            );
            am.cancel(pi);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    private void resolveActionResult(PluginCall call, boolean ok, String error) {
        JSObject res = new JSObject();
        res.put("ok", ok);
        if (error != null) {
            res.put("error", error);
        }
        call.resolve(res);
    }

    private void resolveActionError(PluginCall call, String error) {
        resolveActionResult(call, false, error);
    }
}
