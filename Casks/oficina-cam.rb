cask "oficina-cam" do
  arch arm: "arm64", intel: "x64"

  version "0.100.2"
  sha256 arm:   "079a5e3b9a52ef3abe25e95b5294df8a7b44b3dba2ed20b556ecb6135c008475",
         intel: "eb013ac5454d364089af35f032ffde4dd91d17002abeb2724822e99549e7e5b7"

  url "https://github.com/gitalexcampos/oficina-cam/releases/download/v#{version}/Oficina-CAM_#{version}_macos-#{arch}.dmg",
      verified: "github.com/gitalexcampos/oficina-cam/"
  name "Oficina CAM"
  desc "CAM software for 3-axis and 4-axis CNC machining"
  homepage "https://www.oficinacam.com/"

  auto_updates true
  depends_on macos: ">= :monterey"

  app "Oficina CAM.app"
end
