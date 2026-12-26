package studio.trela.mobile;

import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import android.Manifest;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
    static final String ORIGIN="https://appassets.androidplatform.net";
    static final int PICK=1, GEO=2, MIC=3, SAVE=4;
    WebView web;
    ValueCallback<Uri[]> picker;
    GeolocationPermissions.Callback location;
    String locationOrigin;
    PermissionRequest mic;
    WebMessagePort port;
    OutputStream output;
    boolean saving;
    void toast(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    static boolean local(Uri u){
        return "https".equals(u.getScheme()) && "appassets.androidplatform.net".equals(u.getAuthority());
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(7,18,26));
        root.setOnApplyWindowInsetsListener((v,w)->{
            if(Build.VERSION.SDK_INT>=30){
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
            }else v.setPadding(w.getSystemWindowInsetLeft(),w.getSystemWindowInsetTop(),w.getSystemWindowInsetRight(),w.getSystemWindowInsetBottom());
            return w.consumeSystemWindowInsets();
        });
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(7,18,26));
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request){
                Uri url=request.getUrl();
                if(!local(url))return null;
                String name=url.getPath();
                if(name.startsWith("/"))name=name.substring(1);
                if(name.isEmpty())name="index.html";
                if(name.matches("(vendor/)?[a-zA-Z0-9_.-]+") && "GET".equals(request.getMethod())){
                    try{
                        String ext=name.substring(name.lastIndexOf('.')+1);
                        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                        if(ext.equals("mjs")||ext.equals("js"))mime="text/javascript";
                        if(ext.equals("css"))mime="text/css";
                        return new WebResourceResponse(mime==null?"application/octet-stream":mime,"UTF-8",getAssets().open(name));
                    }catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,new ByteArrayInputStream(new byte[0]));
            }
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(!req.isForMainFrame())return false;
                if(local(u)&&"/index.html".equals(u.getPath()))return false;
                if("https".equals(u.getScheme()) || "http".equals(u.getScheme())){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
                    catch(ActivityNotFoundException ex){toast("ไม่พบเบราว์เซอร์");}
                }
                return true;
            }
            public void onPageFinished(WebView v,String url){
                if(!url.equals(ORIGIN+"/index.html"))return;
                closeSave();
                if(port!=null)port.close();
                WebMessagePort[] pair=v.createWebMessageChannel();
                port=pair[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    public void onMessage(WebMessagePort p,WebMessage message){saveMessage(message.getData());}
                });
                v.postWebMessage(new WebMessage("trela-export",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams config){
                if(picker!=null||!local(Uri.parse(v.getUrl()))){callback.onReceiveValue(null);return true;}
                picker=callback;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,config.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                try{startActivityForResult(i,PICK);}catch(ActivityNotFoundException ex){picker.onReceiveValue(null);picker=null;}
                return true;
            }
            public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
                if(!local(Uri.parse(origin))||location!=null){cb.invoke(origin,false,false);return;}
                if(has(Manifest.permission.ACCESS_COARSE_LOCATION)){cb.invoke(origin,true,false);return;}
                location=cb;locationOrigin=origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},GEO);
            }
            public void onGeolocationPermissionsHidePrompt(){location=null;}
            public void onPermissionRequest(PermissionRequest r){
                if(!local(r.getOrigin())||mic!=null||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)){r.deny();return;}
                mic=r;
                if(has(Manifest.permission.RECORD_AUDIO))finishMic();
                else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);
            }
            public void onPermissionRequestCanceled(PermissionRequest r){if(r==mic)mic=null;}
        });
        if(Build.VERSION.SDK_INT>=33){
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        }
        web.loadUrl(ORIGIN+"/index.html");
    }
    boolean has(String permission){return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;}
    void finishMic(){
        if(mic==null)return;
        if(has(Manifest.permission.RECORD_AUDIO))mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else mic.deny();
        mic=null;
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==GEO&&location!=null){location.invoke(locationOrigin,has(Manifest.permission.ACCESS_COARSE_LOCATION),false);location=null;}
        if(code==MIC)finishMic();
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==PICK&&picker!=null){
            List<Uri> files=new ArrayList<>();
            if(result==RESULT_OK&&data!=null){
                ClipData clip=data.getClipData();
                if(clip!=null){for(int n=0;n<clip.getItemCount();n++)files.add(clip.getItemAt(n).getUri());}
                else if(data.getData()!=null)files.add(data.getData());
            }
            files.removeIf(uri->uri==null||!"content".equals(uri.getScheme()));
            picker.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));picker=null;
        }
        if(code==SAVE&&saving){
            if(result==RESULT_OK&&data!=null&&data.getData()!=null&&"content".equals(data.getData().getScheme())){
                try{
                    output=getContentResolver().openOutputStream(data.getData(),"wt");
                    if(output!=null){reply("next");return;}
                }catch(Exception ex){toast("เปิดไฟล์ไม่ได้");}
            }
            closeSave();reply("cancel");
        }
    }
    void reply(String msg){if(port!=null)port.postMessage(new WebMessage(msg));}
    void closeSave(){
        if(output!=null)try{output.close();}catch(IOException ignored){}
        output=null;saving=false;
    }
    void saveMessage(String data){
        try{
            if(!saving){
                JSONObject meta=new JSONObject(data);
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(meta.optString("mime","application/octet-stream")).putExtra(Intent.EXTRA_TITLE,meta.getString("name"));
                saving=true;startActivityForResult(i,SAVE);
            }else if(data.equals("abort")){closeSave();reply("cancel");}
            else if(output!=null){
                if(data.equals("end")){output.close();output=null;closeSave();reply("saved");toast("บันทึกแล้ว");}
                else {output.write(Base64.decode(data,Base64.DEFAULT));reply("next");}
            }
        }catch(Exception ex){closeSave();reply("cancel");toast("บันทึกไฟล์ไม่สำเร็จ");}
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("typeof mobileBack==='function' && mobileBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
    // A permission prompt pauses the activity while the map is still visible.
    @Override protected void onStop(){web.onPause();super.onStop();}
    @Override protected void onStart(){super.onStart();web.onResume();}
    @Override protected void onDestroy(){closeSave();if(port!=null)port.close();web.destroy();super.onDestroy();}
}
