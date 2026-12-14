package com.vocanomi.app;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "VocaUpdate")
public class VocaUpdatePlugin extends Plugin {
    private static final String REPO="xinchaotoilahuy/VocaNomi";
    private static final long MAX_APK=250L*1024*1024;
    private final java.util.concurrent.ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile String version="", url="", hash="";
    private volatile File downloaded;
    private static boolean newer(String a,String b) {
        if (!a.matches("\\d+\\.\\d+\\.\\d+") || !b.matches("\\d+\\.\\d+\\.\\d+")) return false;
        String[] x=a.split("\\."), y=b.split("\\.");
        try { for(int i=0;i<3;i++){long n=Long.parseLong(x[i]),m=Long.parseLong(y[i]);if(n!=m)return n>m;} } catch(NumberFormatException e){return false;}
        return false;
    }
    private static HttpURLConnection open(String target) throws IOException {
        URL u=new URL(target); if(!"https".equals(u.getProtocol()))throw new IOException("Kết nối không an toàn");
        HttpURLConnection c=(HttpURLConnection)u.openConnection();c.setConnectTimeout(20000);c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent","VocaNomi-Android");c.setRequestProperty("Accept","application/vnd.github+json");
        if(c.getResponseCode()!=200){int code=c.getResponseCode();c.disconnect();throw new IOException("Không tải được dữ liệu (HTTP "+code+")");}
        URL resolved=c.getURL();String host=resolved.getHost().toLowerCase(java.util.Locale.ROOT);
        if(!"https".equals(resolved.getProtocol())||!(host.equals("github.com")||host.equals("api.github.com")||host.endsWith(".githubusercontent.com"))){c.disconnect();throw new IOException("Địa chỉ tải không hợp lệ");}
        return c;
    }
    private static String read(String target,int max) throws IOException {
        HttpURLConnection c=open(target);
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>max)throw new IOException("Dữ liệu quá lớn");out.write(buf,0,n);}return out.toString("UTF-8");
        } finally {c.disconnect();}
    }
    private String current() throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),0).versionName;
    }
    @PluginMethod public void check(PluginCall call) {
        worker.execute(()->{try{
            String installed=current(); JSONArray releases=new JSONArray(read("https://api.github.com/repos/"+REPO+"/releases?per_page=100",5*1024*1024));
            String best="",bestUrl="",bestHash="";
            for(int i=0;i<releases.length();i++){
                JSONObject rel=releases.getJSONObject(i);String tag=rel.optString("tag_name");
                if(rel.optBoolean("draft")||rel.optBoolean("prerelease")||!tag.matches("v\\d+\\.\\d+\\.\\d+"))continue;
                String v=tag.substring(1),filename="VocaNomi-"+v+"-android-universal.apk",base="https://github.com/"+REPO+"/releases/download/"+tag+"/";
                if(!newer(v,installed)||(!best.isEmpty()&&!newer(v,best)))continue;
                JSONArray assets=rel.optJSONArray("assets");if(assets==null)continue;String apk="",sum="",digest="";
                for(int j=0;j<assets.length();j++){JSONObject a=assets.getJSONObject(j);if(!"uploaded".equals(a.optString("state")))continue;String n=a.optString("name"),u=a.optString("browser_download_url");
                    if(n.equals(filename)&&u.equals(base+filename)){apk=u;digest=a.optString("digest","");}
                    if(n.equals(filename+".sha256")&&u.equals(base+filename+".sha256"))sum=u;
                }
                if(apk.isEmpty()||sum.isEmpty())continue;
                String h=digest.startsWith("sha256:")?digest.substring(7):read(sum,512).trim().split("\\s+")[0];
                if(!h.matches("[a-fA-F0-9]{64}"))continue;best=v;bestUrl=apk;bestHash=h.toLowerCase(java.util.Locale.ROOT);
            }
            version=best;url=bestUrl;hash=bestHash;downloaded=null;
            JSObject out=new JSObject();out.put("current",installed);out.put("available",!best.isEmpty());out.put("version",best);call.resolve(out);
        }catch(Exception e){call.reject("Không thể kiểm tra cập nhật: "+e.getMessage());}});
    }
    @PluginMethod public void download(PluginCall call) {
        final String source=url,expected=hash,v=version;
        if(source.isEmpty()||expected.isEmpty()){call.reject("Hãy kiểm tra phiên bản trước.");return;}
        worker.execute(()->{File part=null;HttpURLConnection c=null;try{
            File dir=new File(getContext().getCacheDir(),"updates");if(!dir.exists()&&!dir.mkdirs())throw new IOException("Không tạo được thư mục cập nhật");
            part=File.createTempFile("update-",".part",dir);c=open(source);long total=-1;try{total=Long.parseLong(c.getHeaderField("Content-Length"));}catch(Exception ignored){}if(total>MAX_APK)throw new IOException("Tệp quá lớn");
            MessageDigest md=MessageDigest.getInstance("SHA-256");long size=0;try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(part)){
                byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1){size+=n;if(size>MAX_APK)throw new IOException("Tệp quá lớn");md.update(buf,0,n);out.write(buf,0,n);JSObject progress=new JSObject();progress.put("percent",total>0?(int)(100*size/total):0);notifyListeners("progress",progress);}
            }
            StringBuilder actual=new StringBuilder();for(byte b:md.digest())actual.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
            if(size==0||!actual.toString().equals(expected))throw new IOException("Tệp cập nhật không khớp mã kiểm tra");
            File apk=new File(dir,"VocaNomi-"+v+".apk");if(apk.exists()&&!apk.delete())throw new IOException("Không thay được tệp cũ");if(!part.renameTo(apk))throw new IOException("Không lưu được bản cập nhật");part=null;downloaded=apk;
            JSObject result=new JSObject();result.put("version",v);call.resolve(result);
        }catch(Exception e){call.reject("Không thể tải cập nhật: "+e.getMessage());}finally{if(c!=null)c.disconnect();if(part!=null)part.delete();}});
    }
    @PluginMethod public void install(PluginCall call) {
        File apk=downloaded;if(apk==null||!apk.isFile()){call.reject("Hãy tải bản cập nhật trước.");return;}
        try {
            if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.O&&!getContext().getPackageManager().canRequestPackageInstalls()){
                Intent settings=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName()));getActivity().startActivity(settings);
                JSObject out=new JSObject();out.put("permissionRequired",true);call.resolve(out);return;
            }
            Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",apk);
            Intent intent=new Intent(Intent.ACTION_VIEW);intent.setDataAndType(uri,"application/vnd.android.package-archive");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);getActivity().startActivity(intent);
            JSObject out=new JSObject();out.put("permissionRequired",false);call.resolve(out);
        }catch(Exception e){call.reject("Không thể mở trình cài đặt: "+e.getMessage());}
    }
}
