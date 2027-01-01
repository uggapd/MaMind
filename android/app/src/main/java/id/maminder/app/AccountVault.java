package id.maminder.app;
import android.content.*;
import android.security.keystore.*;
import android.util.Base64;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class AccountVault {
    private static final String ALIAS="mm-v3-firebase";
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("mmSession",Context.MODE_PRIVATE);}
    private static SecretKey key()throws Exception{
        KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);
        if(keys.containsAlias(ALIAS))return (SecretKey)keys.getKey(ALIAS,null);
        KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }
    static synchronized JSONObject load(Context c){
        String raw=prefs(c).getString("v3","");
        if(raw.isEmpty())return null;
        try{
            String[] pair=raw.split(":");
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(pair[0],Base64.NO_WRAP)));
            return new JSONObject(new String(cipher.doFinal(Base64.decode(pair[1],Base64.NO_WRAP)),"UTF-8"));
        }catch(Exception e){return null;}
    }
    static synchronized void save(Context c,JSONObject data)throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key());
        byte[] result=cipher.doFinal(data.toString().getBytes("UTF-8"));
        String raw=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(result,Base64.NO_WRAP);
        if(!prefs(c).edit().putString("v3",raw).commit())throw new java.io.IOException();
    }
    static synchronized void clear(Context c){prefs(c).edit().remove("v3").commit();}
}
