package id.maminder.app;

import org.json.*;
import java.util.*;
import java.net.*;
import java.io.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;

/** Only fixed Google endpoints. Never log request bodies, tokens, keys or URL parameters. */
final class FirebaseWire {
    static final class Failure extends Exception {
        final int status; final String tag;
        Failure(int status,String tag){super(tag);this.status=status;this.tag=tag;}
    }
    final String project,api,app,packageName,sha;
    FirebaseWire(String project,String api,String app,String packageName,String sha){
        this.project=project;this.api=api;this.app=app;this.packageName=packageName;this.sha=sha;
    }
    static String enc(String s)throws Exception{return URLEncoder.encode(s,"UTF-8").replace("+","%20");}
    static String error(int status,JSONObject data){
        JSONObject err=data.optJSONObject("error");
        if(err==null)return "HTTP-"+status;
        String tag=err.optString("message","").split("[ :]",2)[0];
        if(!tag.matches("[A-Z][A-Z_0-9]{2,55}"))tag=err.optString("status","");
        return tag.matches("[A-Z][A-Z_0-9]{2,55}")?tag:"HTTP-"+status;
    }
    JSONObject call(String url,String body,String bearer,boolean form)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try{
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(10000);c.setReadTimeout(15000);
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("X-Android-Package",packageName);
            c.setRequestProperty("X-Android-Cert",sha);
            if(bearer!=null)c.setRequestProperty("Authorization","Bearer "+bearer);
            else c.setRequestProperty("X-Firebase-GMPID",app);
            if(body!=null){
                c.setRequestMethod("POST");c.setDoOutput(true);
                c.setRequestProperty("Content-Type",form?"application/x-www-form-urlencoded":"application/json; charset=utf-8");
                byte[] bytes=body.getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            int status=c.getResponseCode();
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                if(in!=null){
                    byte[] tmp=new byte[8192];int n;
                    while((n=in.read(tmp))!=-1){
                        if(bytes.size()+n>6000000)throw new Failure(413,"SIZE");
                        bytes.write(tmp,0,n);
                    }
                }
            }
            JSONObject data;
            try{data=new JSONObject(bytes.toString("UTF-8"));}
            catch(JSONException e){throw new Failure(status,"HTTP-"+status);}
            if(status!=200)throw new Failure(status,error(status,data));
            return data;
        }finally{c.disconnect();}
    }
    JSONObject signIn(String google)throws Exception{
        JSONObject body=new JSONObject().put("requestUri","https://"+project+".firebaseapp.com")
            .put("postBody","id_token="+enc(google)+"&providerId=google.com").put("returnSecureToken",true);
        JSONObject x=call("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key="+enc(api),body.toString(),null,false);
        if(x.optBoolean("needConfirmation")||x.has("mfaPendingCredential"))throw new Failure(401,"ACCOUNT_CONFIRMATION");
        if(!"google.com".equals(x.optString("providerId"))||x.optString("localId").isEmpty()||
            x.optString("email").isEmpty()||x.optString("idToken").isEmpty()||x.optString("refreshToken").isEmpty())
            throw new Failure(401,"INCOMPLETE");
        return new JSONObject().put("uid",x.getString("localId")).put("email",x.getString("email"))
            .put("token",x.getString("idToken")).put("refresh",x.getString("refreshToken"))
            .put("until",System.currentTimeMillis()+1000L*x.optLong("expiresIn",3600));
    }
    JSONObject renew(JSONObject old)throws Exception{
        JSONObject x=call("https://securetoken.googleapis.com/v1/token?key="+enc(api),
            "grant_type=refresh_token&refresh_token="+enc(old.getString("refresh")),null,true);
        if(!old.getString("uid").equals(x.optString("user_id"))||x.optString("id_token").isEmpty())throw new Failure(401,"SESSION");
        return new JSONObject(old.toString()).put("token",x.getString("id_token")).put("refresh",x.getString("refresh_token"))
            .put("until",System.currentTimeMillis()+1000L*x.optLong("expires_in",3600));
    }
    static JSONObject write(String name,String state,String expected,String revision,JSONObject prior)throws Exception{
        JSONObject condition=new JSONObject();
        if(prior==null){
            if(!"new".equals(expected))throw new Failure(409,"CONFLICT");
            condition.put("exists",false);
        }else{
            if(!expected.equals(prior.getJSONObject("fields").getJSONObject("revision").getString("stringValue")))
                throw new Failure(409,"CONFLICT");
            condition.put("updateTime",prior.getString("updateTime"));
        }
        JSONObject fields=new JSONObject().put("state",new JSONObject().put("stringValue",state))
            .put("revision",new JSONObject().put("stringValue",revision));
        JSONObject row=new JSONObject().put("name",name).put("fields",fields);
        return new JSONObject().put("writes",new JSONArray().put(new JSONObject().put("update",row).put("currentDocument",condition)));
    }
    String agenda(JSONObject profile,String op,String revision,String state)throws Exception{
        String token=profile.getString("token"),uid=profile.getString("uid");
        if(!uid.matches("[A-Za-z0-9_-]{1,128}"))throw new Failure(401,"UID");
        String base="projects/"+project+"/databases/(default)/documents";
        String name=base+"/accounts/"+uid+"/maminders/agenda";
        String root="https://firestore.googleapis.com/v1/";
        JSONObject prior=null;
        try{prior=call(root+name,null,token,false);}
        catch(Failure e){if(e.status!=404||!"NOT_FOUND".equals(e.tag))throw e;}
        if("read".equals(op)){
            if(prior==null)return "{\"hash\":\"\",\"data\":null}";
            JSONObject fields=prior.getJSONObject("fields");
            return new JSONObject().put("hash",fields.getJSONObject("revision").getString("stringValue"))
                .put("data",new JSONObject(fields.getJSONObject("state").getString("stringValue"))).toString();
        }
        if(!"write".equals(op)||state.getBytes(StandardCharsets.UTF_8).length>850000)throw new Failure(413,"SIZE");
        String next=UUID.randomUUID().toString();
        try{call(root+base+":commit",write(name,state,revision,next,prior).toString(),token,false);}
        catch(Failure e){
            if(Arrays.asList("FAILED_PRECONDITION","ALREADY_EXISTS","ABORTED","NOT_FOUND").contains(e.tag))
                throw new Failure(409,"CONFLICT");
            throw e;
        }
        return next;
    }
}
