-- The player's camera is fixed: it can't be turned or zoomed. Two views, switched with V (or R3, or the
-- camera button):
--   "back": behind the shoulders. It swings round slowly behind you while you walk forwards, and stays
--           put while you walk sideways or back, so the controls never spin you in circles.
--   "top":  high above at a slant, always facing the same way, like a map you walk across.
-- Walls and roofs pull it in so it never ends up inside something. Whenever another script takes the camera
-- (photo mode, the death screen) it sets the camera type to Scriptable, and this rig steps aside.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Cam = {}
Cam.mode = "back"
local VIEWS = {
	back = { dist = 12, pitch = math.rad(17), lift = 1.6, ahead = 3 },
	top = { dist = 36, pitch = math.rad(56), lift = 1.0, ahead = 0 },
}
local changed = Instance.new("BindableEvent")
Cam.changed = changed.Event

function Cam.toggle()
	Cam.mode = Cam.mode == "back" and "top" or "back"
	changed:Fire(Cam.mode)
end

-- the camera's flat forward direction
function Cam.forward()
	local cam = workspace.CurrentCamera
	local l = cam and cam.CFrame.LookVector or Vector3.new(0, 0, -1)
	local f = Vector3.new(l.X, 0, l.Z)
	return f.Magnitude > 0.01 and f.Unit or Vector3.new(0, 0, -1)
end

local function angleTo(a, b)
	local d = (b - a) % (2 * math.pi)
	if d > math.pi then d -= 2 * math.pi end
	return d
end

function Cam.start()
	local player = Players.LocalPlayer
	-- the built-in camera still runs underneath: pin its zoom so the wheel never puts it in first person
	pcall(function()
		player.CameraMinZoomDistance = 12
		player.CameraMaxZoomDistance = 12
	end)
	local yaw, pitch, dist, shown = nil, VIEWS.back.pitch, VIEWS.back.dist, VIEWS.back.dist
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	RunService:BindToRenderStep("StraysCamera", Enum.RenderPriority.Camera.Value + 2, function(dt)
		local cam = workspace.CurrentCamera
		if not cam or cam.CameraType ~= Enum.CameraType.Custom then
			yaw = nil
			return
		end
		local char = player.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if not hrp or not hum then return end
		local view = VIEWS[Cam.mode] or VIEWS.back
		if not yaw then
			-- start behind the character
			local l = hrp.CFrame.LookVector
			yaw = math.atan2(-l.X, -l.Z)
		end
		local k = 1 - math.exp(-dt * 6)
		pitch += (view.pitch - pitch) * k
		dist += (view.dist - dist) * k
		if Cam.mode == "back" then
			-- follow only while walking forwards-ish: the more straight ahead, the faster it swings round
			local move = hum.MoveDirection
			if move.Magnitude > 0.1 then
				local fwd = Vector3.new(-math.sin(yaw), 0, -math.cos(yaw))
				local along = move.Unit:Dot(fwd)
				if along > 0.3 then
					local want = math.atan2(-move.X, -move.Z)
					yaw += angleTo(yaw, want) * (1 - math.exp(-dt * 2.4 * along))
				end
			end
		end
		local focus = hrp.Position + Vector3.new(0, view.lift, 0)
		local rot = CFrame.Angles(0, yaw, 0) * CFrame.Angles(-pitch, 0, 0)
		local back = -rot.LookVector
		-- walls, roofs and trees in the way pull the camera in (glass, invisible and non-solid parts don't)
		local ignore = { char }
		local free = dist
		for _ = 1, 5 do
			params.FilterDescendantsInstances = ignore
			local hit = workspace:Raycast(focus, back * dist, params)
			if not hit then break end
			local p = hit.Instance
			if p:IsA("BasePart") and (p.Transparency > 0.6 or not p.CanCollide) then
				table.insert(ignore, p)
			else
				free = math.max(1.5, (hit.Position - focus).Magnitude - 0.8)
				break
			end
		end
		-- pull in at once, ease back out
		if free < shown then shown = free else shown += (free - shown) * (1 - math.exp(-dt * 4)) end
		local pos = focus + back * shown
		local fwdFlat = Vector3.new(-math.sin(yaw), 0, -math.cos(yaw))
		cam.CFrame = CFrame.lookAt(pos, focus + fwdFlat * view.ahead)
		cam.Focus = CFrame.new(focus)
	end)
end

return Cam
