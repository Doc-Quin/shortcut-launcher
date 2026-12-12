using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Launch Menu")]
[assembly: System.Reflection.AssemblyDescription("Windows launcher with folder-driven categories")]
[assembly: System.Reflection.AssemblyProduct("Launch Menu")]
[assembly: System.Reflection.AssemblyCompany("YG")]
[assembly: System.Reflection.AssemblyCopyright("MIT License")]
[assembly: System.Reflection.AssemblyVersion("1.3.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.3.0.0")]

class LaunchMenu
{
    [STAThread]
    static void Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string script = Path.Combine(dir, "launcher.py");

        if (!File.Exists(script))
        {
            MessageBox.Show("launcher.py not found in:\n" + dir,
                "Launch Menu", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        string py = FindPythonW(dir);
        if (py == null)
        {
            MessageBox.Show("pythonw.exe not found.\n\nInstall Python 3 (check 'Add to PATH') "
                + "or drop pythonw.exe next to this exe.",
                "Launch Menu", MessageBoxButtons.OK, MessageBoxIcon.Error);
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
            MessageBox.Show("Failed to start: " + ex.Message,
                "Launch Menu", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static string FindPythonW(string dir)
    {
        string local = Path.Combine(dir, "pythonw.exe");
        if (File.Exists(local)) return local;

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
