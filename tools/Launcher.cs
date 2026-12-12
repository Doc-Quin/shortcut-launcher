using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

class LaunchMenu
{
    [STAThread]
    static void Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string script = Path.Combine(dir, "launcher.py");

        if (!File.Exists(script))
        {
            MessageBox.Show("找不到 launcher.py\n请把本程序放在启动菜单的目录里。",
                "启动菜单", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        string py = FindPythonW(dir);
        if (py == null)
        {
            MessageBox.Show("找不到 pythonw.exe\n请先安装 Python 3（勾选 Add to PATH），\n或把 pythonw.exe 放到本程序同目录。",
                "启动菜单", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        try
        {
            var psi = new ProcessStartInfo(py, "\"" + script + "\"");
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WorkingDirectory = dir;
            Process.Start(psi);
        }
        catch (Exception ex)
        {
            MessageBox.Show("启动失败：" + ex.Message, "启动菜单",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static string FindPythonW(string dir)
    {
        // 1) 同目录
        string local = Path.Combine(dir, "pythonw.exe");
        if (File.Exists(local)) return local;

        // 2) 常见安装位置
        string[] cands = new string[]
        {
            @"C:\Program Files\Python313\pythonw.exe",
            @"C:\Program Files\Python312\pythonw.exe",
            @"C:\Program Files\Python311\pythonw.exe",
            @"C:\Program Files\Python310\pythonw.exe",
            @"C:\Program Files\Python39\pythonw.exe",
            @"C:\Python313\pythonw.exe",
            @"C:\Python312\pythonw.exe",
            @"C:\Python311\pythonw.exe",
            @"C:\Python310\pythonw.exe",
        };
        foreach (string c in cands)
            if (File.Exists(c)) return c;

        // 3) PATH
        string pathVar = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string p in pathVar.Split(';'))
        {
            if (p.Trim().Length == 0) continue;
            try
            {
                string full = Path.Combine(p.Trim(), "pythonw.exe");
                if (File.Exists(full)) return full;
            }
            catch { }
        }
        return null;
    }
}
