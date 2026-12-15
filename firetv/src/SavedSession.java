package app.pagewave.tv;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// One direct server or paired PC per device. Keep the address and session together
// so editing a sign-in field cannot redirect a remembered token.
final class SavedSession implements Provider.SessionWriter {
    // Preserve the v5.6.3 TV key and entry across upgrades.
    private static final String ENTRY="tvSessionV1", ALIAS="pagewave.tv.session.v1";
    private static long current;
    private final long id;
    private final SharedPreferences prefs;
    private final Runnable failed;
    SavedSession(SharedPreferences prefs,Runnable failed){
        this.prefs=prefs;this.failed=failed;
        synchronized(SavedSession.class){id=++current;}
    }
    static boolean exists(SharedPreferences prefs){return prefs.contains(ENTRY);}
    static synchronized void forget(SharedPreferences prefs){
        // Invalidate any delayed token writes from an older login or cover request.
        current++;
        prefs.edit().remove(ENTRY).remove("token").remove("media").apply();
    }
    private SecretKey key(boolean create)throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey found=(SecretKey)store.getKey(ALIAS,null);
        if(found!=null||!create)return found;
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return generator.generateKey();
    }
    @Override public void save(String session){
        try{
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE,key(true));
            String encrypted=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+"."+
                Base64.encodeToString(cipher.doFinal(session.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
            synchronized(SavedSession.class){
                if(id!=current)return;
                if(prefs.edit().putString(ENTRY,encrypted).remove("token").remove("media").commit())return;
            }
        }catch(Exception ignored){/* Continue the current session without saving credentials. */}
        synchronized(SavedSession.class){
            if(id!=current)return;
            prefs.edit().remove(ENTRY).remove("token").remove("media").apply();
        }
        failed.run();
    }
    Connect restore(Provider.Places places,String host)throws Exception{
        String[] parts=prefs.getString(ENTRY,"").split("\\.",-1);
        if(parts.length!=2)throw new java.io.IOException("Invalid saved session");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        byte[] data=cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP));
        String state=new String(data,StandardCharsets.UTF_8);
        return state.startsWith("pc|")?Connect.paired(state,host):new Provider(state,places,this);
    }
}
